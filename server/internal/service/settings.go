package service

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/url"
	"strconv"
	"strings"
)

// ErrInvalidSetting 表示管理端提交的站点设置不合法。
var ErrInvalidSetting = errors.New("invalid site setting")

const (
	// ThemeSystem 跟随访客系统偏好。
	ThemeSystem = "system"
	ThemeLight  = "light"
	ThemeDark   = "dark"

	CardDensityLoose       = "loose"
	CardDensityComfortable = "comfortable"
	CardDensityCompact     = "compact"
	CardDensityDense       = "dense"

	SubCategoryLayoutStack = "stack"
	SubCategoryLayoutTabs  = "tabs"

	CategoryInitialStateExpanded  = "expanded"
	CategoryInitialStateCollapsed = "collapsed"

	SidebarWidthNarrow = "narrow"
	SidebarWidthNormal = "normal"
	SidebarWidthWide   = "wide"

	// LogoModeIconText 沿用既有设置值 text，表示图标加文字。
	LogoModeIconText = "text"
	LogoModeTextOnly = "text_only"
	LogoModeImage    = "image"
)

const (
	maxSiteSearchEngines   = 8
	maxSiteSearchNameLen   = 16
	maxSiteSearchURLLen    = 512
	maxSiteSubtitleLen     = 64
	maxSiteTextLen         = 200
	maxSiteAnnouncementLen = 500
	maxSiteLogoTextLen     = 32
	maxSiteCodeLen         = 32 * 1024
)

const (
	settingSiteDefaultTheme         = "site.default_theme"
	settingSiteCardDensity          = "site.card_density"
	settingSiteSidebarWidth         = "site.sidebar_width"
	settingSiteSubCategoryLayout    = "site.sub_category_layout"
	settingSiteCategoryInitialState = "site.category_initial_state"
	settingSiteCategoryAccordion    = "site.category_accordion"
	settingSiteSearchEnabled        = "site.search_enabled"
	settingSiteSearchEngines        = "site.search_engines"
	settingSiteSearchEngine         = "site.search_engine"
	settingSiteAnnouncement         = "site.announcement"
	settingSiteFooterText           = "site.footer_text"
	settingSiteCustomCSS            = "site.custom_css"
	settingSiteCustomJS             = "site.custom_js"
	settingSiteCustomHeader         = "site.custom_header"
	settingSiteCustomFooter         = "site.custom_footer"
	settingSiteRequireLogin         = "site.require_login"
	settingSiteLogoMode             = "site.logo_mode"
	settingSiteLogoText             = "site.logo_text"
)

// SearchEngineDTO 描述前台搜索框可选的搜索引擎，URL 末尾直接拼接关键词。
type SearchEngineDTO struct {
	Name string `json:"name"`
	URL  string `json:"url"`
}

// defaultSearchEngines 是未配置时下发给前台的搜索引擎列表。
var defaultSearchEngines = []SearchEngineDTO{
	{Name: "谷歌", URL: "https://www.google.com/search?q="},
	{Name: "百度", URL: "https://www.baidu.com/s?wd="},
	{Name: "必应", URL: "https://www.bing.com/search?q="},
	{Name: "GitHub", URL: "https://github.com/search?q="},
}

type UpdateSettingsInput struct {
	Name                 *string
	Subtitle             *string
	Description          *string
	BackgroundLight      *string
	BackgroundDark       *string
	FaviconServiceURL    *string
	LogoMode             *string
	LogoText             *string
	OpenInNewTab         *bool
	DefaultTheme         *string
	CardDensity          *string
	SidebarWidth         *string
	SubCategoryLayout    *string
	CategoryInitialState *string
	CategoryAccordion    *bool
	SearchEnabled        *bool
	SearchEngines        *[]SearchEngineDTO
	SearchEngine         *int
	Announcement         *string
	FooterText           *string
	CustomCSS            *string
	CustomJS             *string
	CustomHeader         *string
	CustomFooter         *string
	RequireLogin         *bool
}

func (s *Service) UpdateSettings(input UpdateSettingsInput) (PublicSiteDTO, error) {
	values := make(map[string]string)
	if input.Name != nil {
		values["site.name"] = strings.TrimSpace(*input.Name)
	}
	if input.Subtitle != nil {
		subtitle := strings.TrimSpace(*input.Subtitle)
		if len([]rune(subtitle)) > maxSiteSubtitleLen {
			return PublicSiteDTO{}, fmt.Errorf("%w: 站点副标题需不超过 %d 个字符", ErrInvalidSetting, maxSiteSubtitleLen)
		}
		values["site.subtitle"] = subtitle
	}
	if input.Description != nil {
		desc := strings.TrimSpace(*input.Description)
		if len([]rune(desc)) > maxSiteTextLen {
			return PublicSiteDTO{}, fmt.Errorf("%w: 站点描述需不超过 %d 个字符", ErrInvalidSetting, maxSiteTextLen)
		}
		values["site.description"] = desc
	}
	if input.BackgroundLight != nil {
		values["site.backgroundLight"] = strings.TrimSpace(*input.BackgroundLight)
	}
	if input.BackgroundDark != nil {
		values["site.backgroundDark"] = strings.TrimSpace(*input.BackgroundDark)
	}
	if input.FaviconServiceURL != nil {
		values["site.favicon_service_url"] = strings.TrimSpace(*input.FaviconServiceURL)
	}
	if input.LogoMode != nil {
		mode := strings.ToLower(strings.TrimSpace(*input.LogoMode))
		if !validLogoMode(mode) {
			return PublicSiteDTO{}, fmt.Errorf("%w: Logo 展示方式无效", ErrInvalidSetting)
		}
		if mode == LogoModeImage && s.store.GetSetting("site.logo_path", "") == "" {
			return PublicSiteDTO{}, fmt.Errorf("%w: 图片 Logo 需先上传图片", ErrInvalidSetting)
		}
		values[settingSiteLogoMode] = mode
	}
	if input.LogoText != nil {
		text := strings.TrimSpace(*input.LogoText)
		if len([]rune(text)) > maxSiteLogoTextLen {
			return PublicSiteDTO{}, fmt.Errorf("%w: 标识文字需不超过 %d 个字符", ErrInvalidSetting, maxSiteLogoTextLen)
		}
		values[settingSiteLogoText] = text
	}
	if input.OpenInNewTab != nil {
		values["link.open_in_new_tab"] = boolSetting(*input.OpenInNewTab)
	}
	if input.DefaultTheme != nil {
		theme := strings.ToLower(strings.TrimSpace(*input.DefaultTheme))
		if !validTheme(theme) {
			return PublicSiteDTO{}, fmt.Errorf("%w: 默认主题需为 system、light 或 dark", ErrInvalidSetting)
		}
		values[settingSiteDefaultTheme] = theme
	}
	if input.CardDensity != nil {
		density := strings.ToLower(strings.TrimSpace(*input.CardDensity))
		if !validCardDensity(density) {
			return PublicSiteDTO{}, fmt.Errorf("%w: 卡片密度需为 loose、comfortable、compact 或 dense", ErrInvalidSetting)
		}
		values[settingSiteCardDensity] = density
	}
	if input.SidebarWidth != nil {
		width := strings.ToLower(strings.TrimSpace(*input.SidebarWidth))
		if !validSidebarWidth(width) {
			return PublicSiteDTO{}, fmt.Errorf("%w: 侧边栏宽度需为 narrow、normal 或 wide", ErrInvalidSetting)
		}
		values[settingSiteSidebarWidth] = width
	}
	if input.SubCategoryLayout != nil {
		layout := strings.ToLower(strings.TrimSpace(*input.SubCategoryLayout))
		if !validSubCategoryLayout(layout) {
			return PublicSiteDTO{}, fmt.Errorf("%w: 二级分类展示方式需为 stack 或 tabs", ErrInvalidSetting)
		}
		values[settingSiteSubCategoryLayout] = layout
	}
	if input.CategoryInitialState != nil {
		state := strings.ToLower(strings.TrimSpace(*input.CategoryInitialState))
		if !validCategoryInitialState(state) {
			return PublicSiteDTO{}, fmt.Errorf("%w: 分类初始状态需为 expanded 或 collapsed", ErrInvalidSetting)
		}
		values[settingSiteCategoryInitialState] = state
	}
	if input.CategoryAccordion != nil {
		values[settingSiteCategoryAccordion] = boolSetting(*input.CategoryAccordion)
	}
	if input.SearchEnabled != nil {
		values[settingSiteSearchEnabled] = boolSetting(*input.SearchEnabled)
	}
	if input.SearchEngines != nil {
		engines, err := normalizeSearchEngines(*input.SearchEngines)
		if err != nil {
			return PublicSiteDTO{}, err
		}
		raw, err := json.Marshal(engines)
		if err != nil {
			return PublicSiteDTO{}, fmt.Errorf("保存搜索引擎: %w", err)
		}
		values[settingSiteSearchEngines] = string(raw)
	}
	if input.SearchEngine != nil {
		engines := s.searchEngines()
		if input.SearchEngines != nil {
			engines = *input.SearchEngines
		}
		if *input.SearchEngine < 0 || *input.SearchEngine > len(engines) {
			return PublicSiteDTO{}, fmt.Errorf("%w: 默认搜索引擎超出列表范围", ErrInvalidSetting)
		}
		values[settingSiteSearchEngine] = strconv.Itoa(*input.SearchEngine)
	}
	if input.Announcement != nil {
		// 公告单行滚动展示，换行与连续空白统一折叠为空格。
		text := strings.Join(strings.Fields(*input.Announcement), " ")
		if len([]rune(text)) > maxSiteAnnouncementLen {
			return PublicSiteDTO{}, fmt.Errorf("%w: 公告需不超过 %d 个字符", ErrInvalidSetting, maxSiteAnnouncementLen)
		}
		values[settingSiteAnnouncement] = text
	}
	if input.FooterText != nil {
		text := strings.TrimSpace(*input.FooterText)
		if len([]rune(text)) > maxSiteTextLen {
			return PublicSiteDTO{}, fmt.Errorf("%w: 页脚文案需不超过 %d 个字符", ErrInvalidSetting, maxSiteTextLen)
		}
		values[settingSiteFooterText] = text
	}
	if input.CustomCSS != nil {
		code := strings.TrimSpace(*input.CustomCSS)
		if len(code) > maxSiteCodeLen {
			return PublicSiteDTO{}, fmt.Errorf("%w: 自定义 CSS 需不超过 %d KB", ErrInvalidSetting, maxSiteCodeLen/1024)
		}
		values[settingSiteCustomCSS] = code
	}
	if input.CustomJS != nil {
		code := strings.TrimSpace(*input.CustomJS)
		if len(code) > maxSiteCodeLen {
			return PublicSiteDTO{}, fmt.Errorf("%w: 自定义脚本需不超过 %d KB", ErrInvalidSetting, maxSiteCodeLen/1024)
		}
		values[settingSiteCustomJS] = code
	}
	if input.CustomHeader != nil {
		code := strings.TrimSpace(*input.CustomHeader)
		if len(code) > maxSiteCodeLen {
			return PublicSiteDTO{}, fmt.Errorf("%w: 自定义 Header 需不超过 %d KB", ErrInvalidSetting, maxSiteCodeLen/1024)
		}
		values[settingSiteCustomHeader] = code
	}
	if input.CustomFooter != nil {
		code := strings.TrimSpace(*input.CustomFooter)
		if len(code) > maxSiteCodeLen {
			return PublicSiteDTO{}, fmt.Errorf("%w: 自定义 Footer 需不超过 %d KB", ErrInvalidSetting, maxSiteCodeLen/1024)
		}
		values[settingSiteCustomFooter] = code
	}
	if input.RequireLogin != nil {
		values[settingSiteRequireLogin] = boolSetting(*input.RequireLogin)
	}
	if err := s.store.SetSettings(values); err != nil {
		return PublicSiteDTO{}, fmt.Errorf("保存站点设置: %w", err)
	}
	return s.GetPublicSite(), nil
}

// RequireLogin 表示访客必须登录后才能读取导航内容。
func (s *Service) RequireLogin() bool {
	return s.siteBool(settingSiteRequireLogin, false)
}

func (s *Service) siteSetting(key, def string) string {
	if v := strings.TrimSpace(s.store.GetSetting(key, "")); v != "" {
		return v
	}
	return def
}

func (s *Service) siteBool(key string, def bool) bool {
	switch strings.ToLower(strings.TrimSpace(s.store.GetSetting(key, ""))) {
	case "1", "true":
		return true
	case "0", "false":
		return false
	default:
		return def
	}
}

// searchEngines 返回已配置的搜索引擎，未配置或内容损坏时回退内置列表。
func (s *Service) searchEngines() []SearchEngineDTO {
	raw := strings.TrimSpace(s.store.GetSetting(settingSiteSearchEngines, ""))
	if raw == "" {
		return append([]SearchEngineDTO(nil), defaultSearchEngines...)
	}
	var list []SearchEngineDTO
	if err := json.Unmarshal([]byte(raw), &list); err != nil {
		return append([]SearchEngineDTO(nil), defaultSearchEngines...)
	}
	return list
}

func boolSetting(v bool) string {
	if v {
		return "1"
	}
	return "0"
}

func validTheme(v string) bool {
	return v == ThemeSystem || v == ThemeLight || v == ThemeDark
}

func validLogoMode(v string) bool {
	return v == LogoModeIconText || v == LogoModeTextOnly || v == LogoModeImage
}

func validCardDensity(v string) bool {
	return v == CardDensityLoose || v == CardDensityComfortable || v == CardDensityCompact || v == CardDensityDense
}

func validSidebarWidth(v string) bool {
	return v == SidebarWidthNarrow || v == SidebarWidthNormal || v == SidebarWidthWide
}

func validSubCategoryLayout(v string) bool {
	return v == SubCategoryLayoutStack || v == SubCategoryLayoutTabs
}

func validCategoryInitialState(v string) bool {
	return v == CategoryInitialStateExpanded || v == CategoryInitialStateCollapsed
}

// normalizeSearchEngines 校验并归一化搜索引擎列表，返回去除首尾空格后的副本。
func normalizeSearchEngines(list []SearchEngineDTO) ([]SearchEngineDTO, error) {
	if len(list) > maxSiteSearchEngines {
		return nil, fmt.Errorf("%w: 搜索引擎最多 %d 个", ErrInvalidSetting, maxSiteSearchEngines)
	}
	seen := make(map[string]struct{}, len(list))
	out := make([]SearchEngineDTO, 0, len(list))
	for i, e := range list {
		name := strings.TrimSpace(e.Name)
		rawURL := strings.TrimSpace(e.URL)
		if name == "" || len([]rune(name)) > maxSiteSearchNameLen {
			return nil, fmt.Errorf("%w: 第 %d 个搜索引擎名称需为 1–%d 个字符", ErrInvalidSetting, i+1, maxSiteSearchNameLen)
		}
		if err := validateSearchURL(rawURL); err != nil {
			return nil, fmt.Errorf("%w: 第 %d 个搜索引擎%v", ErrInvalidSetting, i+1, err)
		}
		key := strings.ToLower(rawURL)
		if _, ok := seen[key]; ok {
			return nil, fmt.Errorf("%w: 搜索引擎地址不能重复", ErrInvalidSetting)
		}
		seen[key] = struct{}{}
		out = append(out, SearchEngineDTO{Name: name, URL: rawURL})
	}
	return out, nil
}

func validateSearchURL(raw string) error {
	if raw == "" || len(raw) > maxSiteSearchURLLen || strings.ContainsAny(raw, " \t\r\n") {
		return fmt.Errorf("地址需为单行且不超过 %d 个字符", maxSiteSearchURLLen)
	}
	u, err := url.Parse(raw)
	if err != nil || u.Host == "" {
		return errors.New("地址格式不正确")
	}
	if u.Scheme != "http" && u.Scheme != "https" {
		return errors.New("地址需以 http:// 或 https:// 开头")
	}
	return nil
}
