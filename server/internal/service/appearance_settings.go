package service

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/url"
	"strconv"
	"strings"
)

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

	ContentWidthNarrow = "narrow"
	ContentWidthNormal = "normal"
	ContentWidthWide   = "wide"
	ContentWidthFull   = "full"

	// LogoModeIconText 沿用既有设置值 text，表示图标加文字。
	LogoModeIconText = "text"
	LogoModeTextOnly = "text_only"
	LogoModeImage    = "image"

	// MobileLayoutCards 为移动端卡片列表，MobileLayoutTiles 为图标网格。
	MobileLayoutCards = "cards"
	MobileLayoutTiles = "tiles"

	// MobileSearchPositionTop 保留顶栏品牌，Hero 位于品牌标识下方，Bare 顶部不展示品牌。
	MobileSearchPositionTop  = "top"
	MobileSearchPositionHero = "hero"
	MobileSearchPositionBare = "bare"
)

const (
	maxSiteSearchEngines   = 8
	maxSiteSearchNameLen   = 16
	maxSiteSearchURLLen    = 512
	maxSiteAnnouncementLen = 500
	maxSiteLogoTextLen     = 32
	maxSiteCodeLen         = 32 * 1024

	// 移动端隐藏分类数量上限，超出视为异常提交。
	maxMobileHiddenCategories = 500
	// 移动端图标网格列数的可选范围与缺省值。
	minMobileTileColumns     = 4
	maxMobileTileColumns     = 5
	defaultMobileTileColumns = 5
)

const (
	settingSiteDefaultTheme         = "site.default_theme"
	settingSiteCardDensity          = "site.card_density"
	settingSiteSidebarWidth         = "site.sidebar_width"
	settingSiteContentWidth         = "site.content_width"
	settingSiteSubCategoryLayout    = "site.sub_category_layout"
	settingSiteCategoryInitialState = "site.category_initial_state"
	settingSiteCategoryAccordion    = "site.category_accordion"
	settingSiteHideCategoryIcons    = "site.hide_category_icons"
	settingSiteSearchEnabled        = "site.search_enabled"
	settingSiteSearchEngines        = "site.search_engines"
	settingSiteSearchEngine         = "site.search_engine"
	settingSiteAnnouncement         = "site.announcement"
	settingSiteFooterText           = "site.footer_text"
	settingSiteCustomCSS            = "site.custom_css"
	settingSiteCustomHeader         = "site.custom_header"
	settingSiteCustomFooter         = "site.custom_footer"
	settingSiteLogoMode             = "site.logo_mode"
	settingSiteLogoText             = "site.logo_text"

	settingSiteMobileLayout              = "site.mobile_layout"
	settingSiteMobileTileColumns         = "site.mobile_tile_columns"
	settingSiteMobileSearchEnabled       = "site.mobile_search_enabled"
	settingSiteMobileSearchPosition      = "site.mobile_search_position"
	settingSiteMobileAnnouncementEnabled = "site.mobile_announcement_enabled"
	settingSiteMobileHiddenCategories    = "site.mobile_hidden_categories"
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

// AppearanceSettingsDTO 是管理端独立读写的前台外观配置；LogoURL 由已上传的图片派生，只读。
type AppearanceSettingsDTO struct {
	DefaultTheme              string            `json:"defaultTheme"`
	LogoMode                  string            `json:"logoMode"`
	LogoText                  string            `json:"logoText"`
	LogoURL                   *string           `json:"logoUrl"`
	CardDensity               string            `json:"cardDensity"`
	SidebarWidth              string            `json:"sidebarWidth"`
	ContentWidth              string            `json:"contentWidth"`
	SubCategoryLayout         string            `json:"subCategoryLayout"`
	CategoryInitialState      string            `json:"categoryInitialState"`
	CategoryAccordion         bool              `json:"categoryAccordion"`
	HideCategoryIcons         bool              `json:"hideCategoryIcons"`
	BackgroundLight           string            `json:"backgroundLight"`
	BackgroundDark            string            `json:"backgroundDark"`
	SearchEnabled             bool              `json:"searchEnabled"`
	SearchEngines             []SearchEngineDTO `json:"searchEngines"`
	SearchEngine              int               `json:"searchEngine"`
	Announcement              string            `json:"announcement"`
	FooterText                string            `json:"footerText"`
	CustomCSS                 string            `json:"customCss"`
	CustomHeader              string            `json:"customHeader"`
	CustomFooter              string            `json:"customFooter"`
	MobileLayout              string            `json:"mobileLayout"`
	MobileTileColumns         int               `json:"mobileTileColumns"`
	MobileSearchEnabled       bool              `json:"mobileSearchEnabled"`
	MobileSearchPosition      string            `json:"mobileSearchPosition"`
	MobileAnnouncementEnabled bool              `json:"mobileAnnouncementEnabled"`
	MobileHiddenCategoryIDs   []int64           `json:"mobileHiddenCategoryIds"`
}

// UpdateAppearanceSettingsInput 的空值表示不修改对应配置。
type UpdateAppearanceSettingsInput struct {
	DefaultTheme              *string            `json:"defaultTheme"`
	LogoMode                  *string            `json:"logoMode"`
	LogoText                  *string            `json:"logoText"`
	CardDensity               *string            `json:"cardDensity"`
	SidebarWidth              *string            `json:"sidebarWidth"`
	ContentWidth              *string            `json:"contentWidth"`
	SubCategoryLayout         *string            `json:"subCategoryLayout"`
	CategoryInitialState      *string            `json:"categoryInitialState"`
	CategoryAccordion         *bool              `json:"categoryAccordion"`
	HideCategoryIcons         *bool              `json:"hideCategoryIcons"`
	BackgroundLight           *string            `json:"backgroundLight"`
	BackgroundDark            *string            `json:"backgroundDark"`
	SearchEnabled             *bool              `json:"searchEnabled"`
	SearchEngines             *[]SearchEngineDTO `json:"searchEngines"`
	SearchEngine              *int               `json:"searchEngine"`
	Announcement              *string            `json:"announcement"`
	FooterText                *string            `json:"footerText"`
	CustomCSS                 *string            `json:"customCss"`
	CustomHeader              *string            `json:"customHeader"`
	CustomFooter              *string            `json:"customFooter"`
	MobileLayout              *string            `json:"mobileLayout"`
	MobileTileColumns         *int               `json:"mobileTileColumns"`
	MobileSearchEnabled       *bool              `json:"mobileSearchEnabled"`
	MobileSearchPosition      *string            `json:"mobileSearchPosition"`
	MobileAnnouncementEnabled *bool              `json:"mobileAnnouncementEnabled"`
	// MobileHiddenCategoryIDs 为移动端隐藏的分类 ID，父级隐藏时其下二级分类一并隐藏。
	MobileHiddenCategoryIDs *[]int64 `json:"mobileHiddenCategoryIds"`
}

// GetAppearanceSettings 返回归一化后的外观配置，未配置项使用代码默认值。
func (s *Service) GetAppearanceSettings() AppearanceSettingsDTO {
	site := s.GetPublicSite()
	return AppearanceSettingsDTO{
		DefaultTheme:              site.DefaultTheme,
		LogoMode:                  site.LogoMode,
		LogoText:                  site.LogoText,
		LogoURL:                   site.LogoURL,
		CardDensity:               site.CardDensity,
		SidebarWidth:              site.SidebarWidth,
		ContentWidth:              site.ContentWidth,
		SubCategoryLayout:         site.SubCategoryLayout,
		CategoryInitialState:      site.CategoryInitialState,
		CategoryAccordion:         site.CategoryAccordion,
		HideCategoryIcons:         site.HideCategoryIcons,
		BackgroundLight:           site.BackgroundLight,
		BackgroundDark:            site.BackgroundDark,
		SearchEnabled:             site.SearchEnabled,
		SearchEngines:             site.SearchEngines,
		SearchEngine:              site.SearchEngine,
		Announcement:              site.Announcement,
		FooterText:                site.FooterText,
		CustomCSS:                 site.CustomCSS,
		CustomHeader:              site.CustomHeader,
		CustomFooter:              site.CustomFooter,
		MobileLayout:              site.MobileLayout,
		MobileTileColumns:         site.MobileTileColumns,
		MobileSearchEnabled:       site.MobileSearchEnabled,
		MobileSearchPosition:      site.MobileSearchPosition,
		MobileAnnouncementEnabled: site.MobileAnnouncementEnabled,
		MobileHiddenCategoryIDs:   site.MobileHiddenCategoryIDs,
	}
}

// UpdateAppearanceSettings 校验并保存外观配置，返回保存后的完整配置。
func (s *Service) UpdateAppearanceSettings(input UpdateAppearanceSettingsInput) (AppearanceSettingsDTO, error) {
	values := make(map[string]string)
	if input.BackgroundLight != nil {
		values["site.backgroundLight"] = strings.TrimSpace(*input.BackgroundLight)
	}
	if input.BackgroundDark != nil {
		values["site.backgroundDark"] = strings.TrimSpace(*input.BackgroundDark)
	}
	if input.LogoMode != nil {
		mode := strings.ToLower(strings.TrimSpace(*input.LogoMode))
		if !validLogoMode(mode) {
			return AppearanceSettingsDTO{}, fmt.Errorf("%w: Logo 展示方式无效", ErrInvalidSetting)
		}
		if mode == LogoModeImage && s.store.GetSetting("site.logo_path", "") == "" {
			return AppearanceSettingsDTO{}, fmt.Errorf("%w: 图片 Logo 需先上传图片", ErrInvalidSetting)
		}
		values[settingSiteLogoMode] = mode
	}
	if input.LogoText != nil {
		text := strings.TrimSpace(*input.LogoText)
		if len([]rune(text)) > maxSiteLogoTextLen {
			return AppearanceSettingsDTO{}, fmt.Errorf("%w: 标识文字需不超过 %d 个字符", ErrInvalidSetting, maxSiteLogoTextLen)
		}
		values[settingSiteLogoText] = text
	}
	if input.DefaultTheme != nil {
		theme := strings.ToLower(strings.TrimSpace(*input.DefaultTheme))
		if !validTheme(theme) {
			return AppearanceSettingsDTO{}, fmt.Errorf("%w: 默认主题需为 system、light 或 dark", ErrInvalidSetting)
		}
		values[settingSiteDefaultTheme] = theme
	}
	if input.CardDensity != nil {
		density := strings.ToLower(strings.TrimSpace(*input.CardDensity))
		if !validCardDensity(density) {
			return AppearanceSettingsDTO{}, fmt.Errorf("%w: 卡片间距需为 loose、comfortable、compact 或 dense", ErrInvalidSetting)
		}
		values[settingSiteCardDensity] = density
	}
	if input.SidebarWidth != nil {
		width := strings.ToLower(strings.TrimSpace(*input.SidebarWidth))
		if !validSidebarWidth(width) {
			return AppearanceSettingsDTO{}, fmt.Errorf("%w: 侧边栏宽度需为 narrow、normal 或 wide", ErrInvalidSetting)
		}
		values[settingSiteSidebarWidth] = width
	}
	if input.ContentWidth != nil {
		width := strings.ToLower(strings.TrimSpace(*input.ContentWidth))
		if !validContentWidth(width) {
			return AppearanceSettingsDTO{}, fmt.Errorf("%w: 内容宽度需为 narrow、normal、wide 或 full", ErrInvalidSetting)
		}
		values[settingSiteContentWidth] = width
	}
	if input.SubCategoryLayout != nil {
		layout := strings.ToLower(strings.TrimSpace(*input.SubCategoryLayout))
		if !validSubCategoryLayout(layout) {
			return AppearanceSettingsDTO{}, fmt.Errorf("%w: 二级分类展示方式需为 stack 或 tabs", ErrInvalidSetting)
		}
		values[settingSiteSubCategoryLayout] = layout
	}
	if input.CategoryInitialState != nil {
		state := strings.ToLower(strings.TrimSpace(*input.CategoryInitialState))
		if !validCategoryInitialState(state) {
			return AppearanceSettingsDTO{}, fmt.Errorf("%w: 分类初始状态需为 expanded 或 collapsed", ErrInvalidSetting)
		}
		values[settingSiteCategoryInitialState] = state
	}
	if input.CategoryAccordion != nil {
		values[settingSiteCategoryAccordion] = boolSetting(*input.CategoryAccordion)
	}
	if input.HideCategoryIcons != nil {
		values[settingSiteHideCategoryIcons] = boolSetting(*input.HideCategoryIcons)
	}
	if input.SearchEnabled != nil {
		values[settingSiteSearchEnabled] = boolSetting(*input.SearchEnabled)
	}
	if input.SearchEngines != nil {
		engines, err := normalizeSearchEngines(*input.SearchEngines)
		if err != nil {
			return AppearanceSettingsDTO{}, err
		}
		raw, err := json.Marshal(engines)
		if err != nil {
			return AppearanceSettingsDTO{}, fmt.Errorf("保存搜索引擎: %w", err)
		}
		values[settingSiteSearchEngines] = string(raw)
	}
	if input.SearchEngine != nil {
		engines := s.searchEngines()
		if input.SearchEngines != nil {
			engines = *input.SearchEngines
		}
		if *input.SearchEngine < 0 || *input.SearchEngine > len(engines) {
			return AppearanceSettingsDTO{}, fmt.Errorf("%w: 默认搜索引擎超出列表范围", ErrInvalidSetting)
		}
		values[settingSiteSearchEngine] = strconv.Itoa(*input.SearchEngine)
	}
	if input.Announcement != nil {
		// 公告单行滚动展示，换行与连续空白统一折叠为空格。
		text := strings.Join(strings.Fields(*input.Announcement), " ")
		if len([]rune(text)) > maxSiteAnnouncementLen {
			return AppearanceSettingsDTO{}, fmt.Errorf("%w: 公告需不超过 %d 个字符", ErrInvalidSetting, maxSiteAnnouncementLen)
		}
		values[settingSiteAnnouncement] = text
	}
	if input.FooterText != nil {
		text := strings.TrimSpace(*input.FooterText)
		if len([]rune(text)) > maxSiteTextLen {
			return AppearanceSettingsDTO{}, fmt.Errorf("%w: 页脚文案需不超过 %d 个字符", ErrInvalidSetting, maxSiteTextLen)
		}
		values[settingSiteFooterText] = text
	}
	if input.CustomCSS != nil {
		code := strings.TrimSpace(*input.CustomCSS)
		if len(code) > maxSiteCodeLen {
			return AppearanceSettingsDTO{}, fmt.Errorf("%w: 自定义 CSS 需不超过 %d KB", ErrInvalidSetting, maxSiteCodeLen/1024)
		}
		values[settingSiteCustomCSS] = code
	}
	if input.CustomHeader != nil {
		code := strings.TrimSpace(*input.CustomHeader)
		if len(code) > maxSiteCodeLen {
			return AppearanceSettingsDTO{}, fmt.Errorf("%w: 自定义 Header 需不超过 %d KB", ErrInvalidSetting, maxSiteCodeLen/1024)
		}
		values[settingSiteCustomHeader] = code
	}
	if input.CustomFooter != nil {
		code := strings.TrimSpace(*input.CustomFooter)
		if len(code) > maxSiteCodeLen {
			return AppearanceSettingsDTO{}, fmt.Errorf("%w: 自定义 Footer 需不超过 %d KB", ErrInvalidSetting, maxSiteCodeLen/1024)
		}
		values[settingSiteCustomFooter] = code
	}
	if input.MobileLayout != nil {
		layout := strings.ToLower(strings.TrimSpace(*input.MobileLayout))
		if !validMobileLayout(layout) {
			return AppearanceSettingsDTO{}, fmt.Errorf("%w: 移动端展示模式需为 cards 或 tiles", ErrInvalidSetting)
		}
		values[settingSiteMobileLayout] = layout
	}
	if input.MobileTileColumns != nil {
		columns := *input.MobileTileColumns
		if columns < minMobileTileColumns || columns > maxMobileTileColumns {
			return AppearanceSettingsDTO{}, fmt.Errorf("%w: 移动端图标列数需为 %d–%d", ErrInvalidSetting, minMobileTileColumns, maxMobileTileColumns)
		}
		values[settingSiteMobileTileColumns] = strconv.Itoa(columns)
	}
	if input.MobileSearchEnabled != nil {
		values[settingSiteMobileSearchEnabled] = boolSetting(*input.MobileSearchEnabled)
	}
	if input.MobileSearchPosition != nil {
		position := strings.ToLower(strings.TrimSpace(*input.MobileSearchPosition))
		if !validMobileSearchPosition(position) {
			return AppearanceSettingsDTO{}, fmt.Errorf("%w: 移动端搜索栏位置需为 top、hero 或 bare", ErrInvalidSetting)
		}
		values[settingSiteMobileSearchPosition] = position
	}
	if input.MobileAnnouncementEnabled != nil {
		values[settingSiteMobileAnnouncementEnabled] = boolSetting(*input.MobileAnnouncementEnabled)
	}
	if input.MobileHiddenCategoryIDs != nil {
		ids, err := normalizeMobileCategoryIDs(*input.MobileHiddenCategoryIDs)
		if err != nil {
			return AppearanceSettingsDTO{}, err
		}
		raw, err := json.Marshal(ids)
		if err != nil {
			return AppearanceSettingsDTO{}, fmt.Errorf("保存移动端隐藏分类: %w", err)
		}
		values[settingSiteMobileHiddenCategories] = string(raw)
	}
	if err := s.store.SetSettings(values); err != nil {
		return AppearanceSettingsDTO{}, fmt.Errorf("保存外观设置: %w", err)
	}
	return s.GetAppearanceSettings(), nil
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

func validContentWidth(v string) bool {
	return v == ContentWidthNarrow || v == ContentWidthNormal || v == ContentWidthWide || v == ContentWidthFull
}

func validSubCategoryLayout(v string) bool {
	return v == SubCategoryLayoutStack || v == SubCategoryLayoutTabs
}

func validCategoryInitialState(v string) bool {
	return v == CategoryInitialStateExpanded || v == CategoryInitialStateCollapsed
}

func validMobileLayout(v string) bool {
	return v == MobileLayoutCards || v == MobileLayoutTiles
}

func validMobileSearchPosition(v string) bool {
	return v == MobileSearchPositionTop || v == MobileSearchPositionHero || v == MobileSearchPositionBare
}

// normalizeMobileCategoryIDs 校验并去重隐藏分类 ID。
func normalizeMobileCategoryIDs(list []int64) ([]int64, error) {
	if len(list) > maxMobileHiddenCategories {
		return nil, fmt.Errorf("%w: 移动端隐藏分类最多 %d 个", ErrInvalidSetting, maxMobileHiddenCategories)
	}
	seen := make(map[int64]struct{}, len(list))
	out := make([]int64, 0, len(list))
	for _, id := range list {
		if id <= 0 {
			return nil, fmt.Errorf("%w: 移动端隐藏分类 ID 无效", ErrInvalidSetting)
		}
		if _, ok := seen[id]; ok {
			continue
		}
		seen[id] = struct{}{}
		out = append(out, id)
	}
	return out, nil
}

// mobileHiddenCategoryIDs 读取已配置的隐藏分类，未配置或内容损坏时返回空列表。
func (s *Service) mobileHiddenCategoryIDs() []int64 {
	raw := strings.TrimSpace(s.store.GetSetting(settingSiteMobileHiddenCategories, ""))
	if raw == "" {
		return []int64{}
	}
	var list []int64
	if err := json.Unmarshal([]byte(raw), &list); err != nil {
		return []int64{}
	}
	out := make([]int64, 0, len(list))
	for _, id := range list {
		if id > 0 {
			out = append(out, id)
		}
	}
	return out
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
