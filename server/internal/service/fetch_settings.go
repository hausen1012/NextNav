package service

import (
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
)

const (
	settingFetchHTMLUserAgent    = "fetch.html_user_agent"
	settingFetchIconUserAgent    = "fetch.icon_user_agent"
	settingFetchHealthUserAgent  = "fetch.health_user_agent"
	settingFetchClientTimeout    = "fetch.client_timeout_ms"
	settingFetchMetaTimeout      = "fetch.meta_timeout_ms"
	settingFetchFaviconTimeout   = "fetch.favicon_timeout_ms"
	settingFetchHealthTimeout    = "fetch.health_timeout_ms"
	settingFetchHTMLMaxBytes     = "fetch.html_max_bytes"
	settingFetchIconMaxBytes     = "fetch.icon_max_bytes"
	settingFetchHealthWorkers    = "fetch.health_concurrency"
	settingFetchHealthPrivate    = "fetch.health_allow_private"
	settingFaviconAllowedDomains = "favicon.allowed_domains"
	// 代理地址可能含账号密码，使用 secret. 前缀避免随备份导出。
	settingProxyURL = "secret.proxy_url"
)

const (
	minFetchTimeoutMs = 100
	maxFetchTimeoutMs = 120000
	minFetchBytes     = 1024
	maxFetchBytes     = 10 * 1024 * 1024
	maxFetchWorkers   = 50
	maxFetchUALength  = 512
	maxProxyURLLength = 512
)

// FetchSettingsDTO 是可运行时修改的网络请求、图标、健康检测与防盗链参数；安全基线保持只读。
type FetchSettingsDTO struct {
	HTMLUserAgent         string `json:"htmlUserAgent"`
	IconUserAgent         string `json:"iconUserAgent"`
	HealthUserAgent       string `json:"healthUserAgent"`
	ClientTimeoutMs       int    `json:"clientTimeoutMs"`
	MetaTimeoutMs         int    `json:"metaTimeoutMs"`
	FaviconTimeoutMs      int    `json:"faviconTimeoutMs"`
	HealthTimeoutMs       int    `json:"healthTimeoutMs"`
	HTMLMaxBytes          int    `json:"htmlMaxBytes"`
	IconMaxBytes          int    `json:"iconMaxBytes"`
	HealthConcurrency     int    `json:"healthConcurrency"`
	HealthAllowPrivate    bool   `json:"healthAllowPrivate"`
	CheckInterval         string `json:"checkInterval"`
	FaviconAllowedDomains string `json:"faviconAllowedDomains"`
	ProxyURL              string `json:"proxyUrl"`
}

// UpdateFetchSettingsInput 的 nil 字段表示不修改；空字符串、0 或与默认值相同的布尔值表示恢复代码默认值。
type UpdateFetchSettingsInput struct {
	HTMLUserAgent         *string `json:"htmlUserAgent"`
	IconUserAgent         *string `json:"iconUserAgent"`
	HealthUserAgent       *string `json:"healthUserAgent"`
	ClientTimeoutMs       *int    `json:"clientTimeoutMs"`
	MetaTimeoutMs         *int    `json:"metaTimeoutMs"`
	FaviconTimeoutMs      *int    `json:"faviconTimeoutMs"`
	HealthTimeoutMs       *int    `json:"healthTimeoutMs"`
	HTMLMaxBytes          *int    `json:"htmlMaxBytes"`
	IconMaxBytes          *int    `json:"iconMaxBytes"`
	HealthConcurrency     *int    `json:"healthConcurrency"`
	HealthAllowPrivate    *bool   `json:"healthAllowPrivate"`
	CheckInterval         *string `json:"checkInterval"`
	FaviconAllowedDomains *string `json:"faviconAllowedDomains"`
	ProxyURL              *string `json:"proxyUrl"`
}

// fetchSettingsFromStore 返回已持久化的覆盖配置；未配置字段保持零值，运行时由 fetchPolicyFromSettings 回退代码默认值。
// 布尔开关直接返回生效值，便于管理端展示当前状态。
func (s *Service) fetchSettingsFromStore() FetchSettingsDTO {
	return FetchSettingsDTO{
		HTMLUserAgent:         s.store.GetSetting(settingFetchHTMLUserAgent, ""),
		IconUserAgent:         s.store.GetSetting(settingFetchIconUserAgent, ""),
		HealthUserAgent:       s.store.GetSetting(settingFetchHealthUserAgent, ""),
		ClientTimeoutMs:       s.settingInt(settingFetchClientTimeout, 0),
		MetaTimeoutMs:         s.settingInt(settingFetchMetaTimeout, 0),
		FaviconTimeoutMs:      s.settingInt(settingFetchFaviconTimeout, 0),
		HealthTimeoutMs:       s.settingInt(settingFetchHealthTimeout, 0),
		HTMLMaxBytes:          s.settingInt(settingFetchHTMLMaxBytes, 0),
		IconMaxBytes:          s.settingInt(settingFetchIconMaxBytes, 0),
		HealthConcurrency:     s.settingInt(settingFetchHealthWorkers, 0),
		HealthAllowPrivate:    s.settingBool(settingFetchHealthPrivate, true),
		FaviconAllowedDomains: s.store.GetSetting(settingFaviconAllowedDomains, ""),
		ProxyURL:              s.store.GetSetting(settingProxyURL, ""),
	}
}

func (s *Service) settingInt(key string, def int) int {
	v := s.store.GetSetting(key, "")
	if v == "" {
		return def
	}
	n, err := strconv.Atoi(v)
	if err != nil {
		return def
	}
	return n
}

func (s *Service) settingBool(key string, def bool) bool {
	v := strings.TrimSpace(s.store.GetSetting(key, ""))
	if v == "" {
		return def
	}
	return v == "1" || strings.EqualFold(v, "true")
}

func fetchPolicyFromSettings(d FetchSettingsDTO) FetchPolicy {
	p := defaultFetchPolicy()
	if v := strings.TrimSpace(d.HTMLUserAgent); v != "" {
		p.HTMLUserAgent = v
	}
	if v := strings.TrimSpace(d.IconUserAgent); v != "" {
		p.IconUserAgent = v
	}
	if v := strings.TrimSpace(d.HealthUserAgent); v != "" {
		p.HealthUserAgent = v
	}
	p.ClientTimeout = fetchDuration(d.ClientTimeoutMs, p.ClientTimeout)
	p.MetaTimeout = fetchDuration(d.MetaTimeoutMs, p.MetaTimeout)
	p.FaviconTimeout = fetchDuration(d.FaviconTimeoutMs, p.FaviconTimeout)
	p.HealthTimeout = fetchDuration(d.HealthTimeoutMs, p.HealthTimeout)
	p.HTMLMaxBytes = int64(fetchBounded(d.HTMLMaxBytes, minFetchBytes, maxFetchBytes, int(p.HTMLMaxBytes)))
	p.IconMaxBytes = int64(fetchBounded(d.IconMaxBytes, minFetchBytes, maxFetchBytes, int(p.IconMaxBytes)))
	p.HealthConcurrency = fetchBounded(d.HealthConcurrency, 1, maxFetchWorkers, p.HealthConcurrency)
	p.HealthAllowPrivate = d.HealthAllowPrivate
	if u, err := parseProxyURL(d.ProxyURL); err == nil {
		p.ProxyURL = u
	}
	return p
}

func fetchDuration(ms int, def time.Duration) time.Duration {
	if ms < minFetchTimeoutMs || ms > maxFetchTimeoutMs {
		return def
	}
	return time.Duration(ms) * time.Millisecond
}

func fetchBounded(v, min, max, def int) int {
	if v < min || v > max {
		return def
	}
	return v
}

// parseProxyURL 解析管理员配置的出站代理；空地址表示直连。
func parseProxyURL(raw string) (*url.URL, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return nil, nil
	}
	if len(raw) > maxProxyURLLength || strings.ContainsAny(raw, "\r\n") {
		return nil, fmt.Errorf("proxyUrl 需为单行且不超过 %d 个字符", maxProxyURLLength)
	}
	u, err := url.Parse(raw)
	if err != nil {
		return nil, fmt.Errorf("proxyUrl 格式不正确: %w", err)
	}
	u.Scheme = strings.ToLower(u.Scheme)
	if u.Scheme != "http" && u.Scheme != "https" && u.Scheme != "socks5" && u.Scheme != "socks5h" {
		return nil, fmt.Errorf("proxyUrl 仅支持 http、https、socks5 或 socks5h")
	}
	if u.Hostname() == "" {
		return nil, fmt.Errorf("proxyUrl 缺少主机地址")
	}
	return u, nil
}

func (s *Service) applyFetchSettings() {
	settings := s.fetchSettingsFromStore()
	policy := fetchPolicyFromSettings(settings)
	client := newSafeHTTPClientForPolicy(policy)

	s.fetchMu.Lock()
	previous := s.fetchClient
	s.fetchSettings = settings
	s.fetchPolicy = policy
	s.fetchClient = client
	s.fetchMu.Unlock()

	if previous != nil {
		previous.CloseIdleConnections()
	}
}

func (s *Service) GetFetchSettings() FetchSettingsDTO {
	s.fetchMu.RLock()
	d := s.fetchSettings
	s.fetchMu.RUnlock()
	d.CheckInterval = s.currentCheckInterval()
	return d
}

func (s *Service) fetchRuntime() (FetchPolicy, *http.Client) {
	s.fetchMu.RLock()
	defer s.fetchMu.RUnlock()
	return s.fetchPolicy, s.fetchClient
}

func (s *Service) UpdateFetchSettings(input UpdateFetchSettingsInput) (FetchSettingsDTO, error) {
	if err := validateFetchSettings(input); err != nil {
		return FetchSettingsDTO{}, err
	}

	if err := s.writeFetchString(settingFetchHTMLUserAgent, input.HTMLUserAgent); err != nil {
		return FetchSettingsDTO{}, err
	}
	if err := s.writeFetchString(settingFetchIconUserAgent, input.IconUserAgent); err != nil {
		return FetchSettingsDTO{}, err
	}
	if err := s.writeFetchString(settingFetchHealthUserAgent, input.HealthUserAgent); err != nil {
		return FetchSettingsDTO{}, err
	}
	if err := s.writeFetchInt(settingFetchClientTimeout, input.ClientTimeoutMs); err != nil {
		return FetchSettingsDTO{}, err
	}
	if err := s.writeFetchInt(settingFetchMetaTimeout, input.MetaTimeoutMs); err != nil {
		return FetchSettingsDTO{}, err
	}
	if err := s.writeFetchInt(settingFetchFaviconTimeout, input.FaviconTimeoutMs); err != nil {
		return FetchSettingsDTO{}, err
	}
	if err := s.writeFetchInt(settingFetchHealthTimeout, input.HealthTimeoutMs); err != nil {
		return FetchSettingsDTO{}, err
	}
	if err := s.writeFetchInt(settingFetchHTMLMaxBytes, input.HTMLMaxBytes); err != nil {
		return FetchSettingsDTO{}, err
	}
	if err := s.writeFetchInt(settingFetchIconMaxBytes, input.IconMaxBytes); err != nil {
		return FetchSettingsDTO{}, err
	}
	if err := s.writeFetchInt(settingFetchHealthWorkers, input.HealthConcurrency); err != nil {
		return FetchSettingsDTO{}, err
	}
	if err := s.writeFetchBool(settingFetchHealthPrivate, input.HealthAllowPrivate, true); err != nil {
		return FetchSettingsDTO{}, err
	}
	if err := s.writeFetchString(settingFaviconAllowedDomains, input.FaviconAllowedDomains); err != nil {
		return FetchSettingsDTO{}, err
	}
	if err := s.writeFetchString(settingProxyURL, input.ProxyURL); err != nil {
		return FetchSettingsDTO{}, err
	}
	if err := s.writeFetchString(settingCheckInterval, input.CheckInterval); err != nil {
		return FetchSettingsDTO{}, err
	}

	s.applyFetchSettings()
	s.applyCheckSettings()
	return s.GetFetchSettings(), nil
}

func (s *Service) writeFetchString(key string, v *string) error {
	if v == nil {
		return nil
	}
	value := strings.TrimSpace(*v)
	if value == "" {
		return s.store.DeleteSetting(key)
	}
	return s.store.SetSetting(key, value)
}

func (s *Service) writeFetchInt(key string, v *int) error {
	if v == nil {
		return nil
	}
	if *v == 0 {
		return s.store.DeleteSetting(key)
	}
	return s.store.SetSetting(key, strconv.Itoa(*v))
}

// writeFetchBool 写入布尔配置；与默认值相同时删除配置项。
func (s *Service) writeFetchBool(key string, v *bool, def bool) error {
	if v == nil {
		return nil
	}
	if *v == def {
		return s.store.DeleteSetting(key)
	}
	if *v {
		return s.store.SetSetting(key, "1")
	}
	return s.store.SetSetting(key, "0")
}

func validateFetchSettings(input UpdateFetchSettingsInput) error {
	if input.CheckInterval != nil {
		if err := validateCheckInterval(*input.CheckInterval); err != nil {
			return err
		}
	}
	if input.ProxyURL != nil {
		if _, err := parseProxyURL(*input.ProxyURL); err != nil {
			return err
		}
	}
	for name, v := range map[string]*string{
		"htmlUserAgent":   input.HTMLUserAgent,
		"iconUserAgent":   input.IconUserAgent,
		"healthUserAgent": input.HealthUserAgent,
	} {
		if v == nil {
			continue
		}
		value := strings.TrimSpace(*v)
		if value == "" {
			continue
		}
		if len([]rune(value)) > maxFetchUALength || strings.ContainsAny(value, "\r\n") {
			return fmt.Errorf("%s 需为单行且不超过 %d 个字符", name, maxFetchUALength)
		}
	}
	for name, v := range map[string]*int{
		"clientTimeoutMs":   input.ClientTimeoutMs,
		"metaTimeoutMs":     input.MetaTimeoutMs,
		"faviconTimeoutMs":  input.FaviconTimeoutMs,
		"healthTimeoutMs":   input.HealthTimeoutMs,
		"htmlMaxBytes":      input.HTMLMaxBytes,
		"iconMaxBytes":      input.IconMaxBytes,
		"healthConcurrency": input.HealthConcurrency,
	} {
		if v == nil || *v == 0 {
			continue
		}
		min, max := minFetchTimeoutMs, maxFetchTimeoutMs
		if name == "htmlMaxBytes" || name == "iconMaxBytes" {
			min, max = minFetchBytes, maxFetchBytes
		}
		if name == "healthConcurrency" {
			min, max = 1, maxFetchWorkers
		}
		if *v < min || *v > max {
			return fmt.Errorf("%s 取值范围 %d–%d", name, min, max)
		}
	}
	return nil
}
