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
	settingFetchAllowPrivate     = "fetch.allow_private"
	settingFetchInsecureSkipTLS  = "fetch.insecure_skip_verify"
	settingFaviconAllowedDomains = "favicon.allowed_domains"
	settingFaviconFallbacks      = "favicon.fallback_services"
	// 代理地址可能含账号密码，使用 secret. 前缀避免随备份导出。
	settingProxyURL = "secret.proxy_url"
)

const (
	minFetchTimeoutMs       = 100
	maxFetchTimeoutMs       = 120000
	minFetchBytes           = 1024
	maxFetchBytes           = 10 * 1024 * 1024
	maxFetchWorkers         = 50
	maxFetchUALength        = 512
	maxProxyURLLength       = 512
	maxFaviconFallbacks     = 6
	maxFaviconFallbackBytes = 300
)

// 内网访问范围：单开关三态，避免"允许抓取但不允许检测"这类互相矛盾的组合。
const (
	PrivateAccessNone   = "none"
	PrivateAccessHealth = "health"
	PrivateAccessAll    = "all"
)

// parsePrivateAccess 归一化内网访问范围，空值表示恢复默认值。
func parsePrivateAccess(raw string) (string, bool) {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "", PrivateAccessHealth:
		return PrivateAccessHealth, true
	case PrivateAccessNone:
		return PrivateAccessNone, true
	case PrivateAccessAll:
		return PrivateAccessAll, true
	}
	return "", false
}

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
	PrivateAccess         string `json:"privateAccess"`
	CheckInterval         string `json:"checkInterval"`
	FaviconAllowedDomains string `json:"faviconAllowedDomains"`
	FaviconFallbacks      string `json:"faviconFallbacks"`
	ProxyURL              string `json:"proxyUrl"`
	InsecureSkipVerify    bool   `json:"insecureSkipVerify"`
}

// UpdateFetchSettingsInput 的 nil 字段表示不修改；空字符串或 0 表示恢复代码默认值。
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
	PrivateAccess         *string `json:"privateAccess"`
	CheckInterval         *string `json:"checkInterval"`
	FaviconAllowedDomains *string `json:"faviconAllowedDomains"`
	FaviconFallbacks      *string `json:"faviconFallbacks"`
	ProxyURL              *string `json:"proxyUrl"`
	InsecureSkipVerify    *bool   `json:"insecureSkipVerify"`
}

// fetchSettingsFromStore 返回已持久化的覆盖配置；未配置字段保持零值，布尔开关使用代码默认值。
// 内网访问范围由健康检测与抓取两个存储项推导成单一状态，便于管理端展示。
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
		PrivateAccess:         s.privateAccessFromStore(),
		FaviconAllowedDomains: s.store.GetSetting(settingFaviconAllowedDomains, ""),
		FaviconFallbacks:      s.store.GetSetting(settingFaviconFallbacks, ""),
		ProxyURL:              s.store.GetSetting(settingProxyURL, ""),
		InsecureSkipVerify:    s.settingBool(settingFetchInsecureSkipTLS, defaultInsecureSkipVerify),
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

// privateAccessFromStore 由两个存储开关推导当前内网访问范围；抓取放行隐含检测放行。
func (s *Service) privateAccessFromStore() string {
	if s.settingBool(settingFetchAllowPrivate, false) {
		return PrivateAccessAll
	}
	if s.settingBool(settingFetchHealthPrivate, true) {
		return PrivateAccessHealth
	}
	return PrivateAccessNone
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
	p.HealthAllowPrivate = d.PrivateAccess != PrivateAccessNone
	p.AllowPrivateFetch = d.PrivateAccess == PrivateAccessAll
	p.InsecureSkipVerify = d.InsecureSkipVerify
	if list := parseFaviconFallbacks(d.FaviconFallbacks); len(list) > 0 {
		p.FaviconFallbacks = list
	}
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

// faviconFallbackLines 按行拆分兜底图标服务配置，保留原顺序并去除空行。
func faviconFallbackLines(raw string) []string {
	lines := make([]string, 0, maxFaviconFallbacks)
	for _, line := range strings.Split(raw, "\n") {
		if item := strings.TrimSpace(line); item != "" {
			lines = append(lines, item)
		}
	}
	return lines
}

// parseFaviconFallbacks 解析已持久化的兜底图标服务，丢弃非法与重复项；空结果由调用方回退内置列表。
func parseFaviconFallbacks(raw string) []string {
	lines := faviconFallbackLines(raw)
	out := make([]string, 0, len(lines))
	seen := make(map[string]struct{}, len(lines))
	for _, line := range lines {
		key := strings.ToLower(line)
		if _, ok := seen[key]; ok || validateFaviconFallback(line) != nil {
			continue
		}
		seen[key] = struct{}{}
		out = append(out, line)
		if len(out) == maxFaviconFallbacks {
			break
		}
	}
	return out
}

// validateFaviconFallback 校验单个兜底图标服务模板，支持 {domain} 占位符或前缀拼接。
func validateFaviconFallback(raw string) error {
	if len(raw) > maxFaviconFallbackBytes {
		return fmt.Errorf("需不超过 %d 个字符", maxFaviconFallbackBytes)
	}
	if strings.ContainsAny(raw, " \t") {
		return fmt.Errorf("不能包含空白字符")
	}
	u, err := url.Parse(raw)
	if err != nil || u.Host == "" {
		return fmt.Errorf("地址格式不正确")
	}
	if u.Scheme != "http" && u.Scheme != "https" {
		return fmt.Errorf("需以 http:// 或 https:// 开头")
	}
	return nil
}

// validateFaviconFallbacks 校验整段配置，条目超限或存在非法地址时报错。
func validateFaviconFallbacks(raw string) error {
	lines := faviconFallbackLines(raw)
	if len(lines) > maxFaviconFallbacks {
		return fmt.Errorf("faviconFallbacks 最多 %d 条", maxFaviconFallbacks)
	}
	for _, line := range lines {
		if err := validateFaviconFallback(line); err != nil {
			return fmt.Errorf("faviconFallbacks 中的 %s %w", line, err)
		}
	}
	return nil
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
	if err := s.writePrivateAccess(input.PrivateAccess); err != nil {
		return FetchSettingsDTO{}, err
	}
	if err := s.writeFetchString(settingFaviconAllowedDomains, input.FaviconAllowedDomains); err != nil {
		return FetchSettingsDTO{}, err
	}
	if err := s.writeFetchString(settingFaviconFallbacks, input.FaviconFallbacks); err != nil {
		return FetchSettingsDTO{}, err
	}
	if err := s.writeFetchString(settingProxyURL, input.ProxyURL); err != nil {
		return FetchSettingsDTO{}, err
	}
	if err := s.writeFetchBool(settingFetchInsecureSkipTLS, input.InsecureSkipVerify, defaultInsecureSkipVerify); err != nil {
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

// writePrivateAccess 把三态范围拆回健康检测与抓取两个存储项，与默认值相同的项直接删除。
func (s *Service) writePrivateAccess(v *string) error {
	if v == nil {
		return nil
	}
	mode, ok := parsePrivateAccess(*v)
	if !ok {
		return fmt.Errorf("privateAccess 仅支持 none、health 或 all")
	}
	health := mode != PrivateAccessNone
	allowFetch := mode == PrivateAccessAll
	if err := s.writeFetchBool(settingFetchHealthPrivate, &health, true); err != nil {
		return err
	}
	return s.writeFetchBool(settingFetchAllowPrivate, &allowFetch, false)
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
	if input.FaviconFallbacks != nil {
		if err := validateFaviconFallbacks(*input.FaviconFallbacks); err != nil {
			return err
		}
	}
	if input.PrivateAccess != nil {
		if _, ok := parsePrivateAccess(*input.PrivateAccess); !ok {
			return fmt.Errorf("privateAccess 仅支持 none、health 或 all")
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
