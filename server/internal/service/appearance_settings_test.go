package service_test

import (
	"errors"
	"strings"
	"testing"

	"nextnav/internal/service"
)

func TestAppearanceBackgroundLightAndDark(t *testing.T) {
	svc, _ := newTestService(t)

	light, dark := "#ffffff", "#0f1114"
	if _, err := svc.UpdateAppearanceSettings(service.UpdateAppearanceSettingsInput{
		BackgroundLight: &light,
		BackgroundDark:  &dark,
	}); err != nil {
		t.Fatalf("更新背景色: %v", err)
	}

	appearance := svc.GetAppearanceSettings()
	if appearance.BackgroundLight != light {
		t.Errorf("亮色背景 = %q，期望 %q", appearance.BackgroundLight, light)
	}
	if appearance.BackgroundDark != dark {
		t.Errorf("暗色背景 = %q，期望 %q", appearance.BackgroundDark, dark)
	}
	if site := svc.GetPublicSite(); site.BackgroundLight != light || site.BackgroundDark != dark {
		t.Errorf("公开站点未反映背景色: %+v", site)
	}
}

func TestAppearanceDisplayAndContentSettings(t *testing.T) {
	svc, _ := newTestService(t)

	theme := service.ThemeDark
	density := service.CardDensityDense
	sidebarWidth := service.SidebarWidthWide
	contentWidth := service.ContentWidthFull
	subLayout := service.SubCategoryLayoutTabs
	categoryState := service.CategoryInitialStateCollapsed
	categoryAccordion := true
	searchEnabled := false
	searchEngine := 1
	announcement := "内部导航  仅限\n办公网访问"
	footer := "© 2026 某某团队"
	customCSS := ".nav-card { opacity: 0.9; }"
	customHeader := "<div class=\"banner\">顶部</div>"
	customFooter := "<p>底部</p>"
	engines := []service.SearchEngineDTO{
		{Name: " 谷歌 ", URL: " https://www.google.com/search?q= "},
		{Name: "维基", URL: "https://zh.wikipedia.org/w/index.php?search="},
	}

	appearance, err := svc.UpdateAppearanceSettings(service.UpdateAppearanceSettingsInput{
		DefaultTheme:         &theme,
		CardDensity:          &density,
		SidebarWidth:         &sidebarWidth,
		ContentWidth:         &contentWidth,
		SubCategoryLayout:    &subLayout,
		CategoryInitialState: &categoryState,
		CategoryAccordion:    &categoryAccordion,
		SearchEnabled:        &searchEnabled,
		SearchEngines:        &engines,
		SearchEngine:         &searchEngine,
		Announcement:         &announcement,
		FooterText:           &footer,
		CustomCSS:            &customCSS,
		CustomHeader:         &customHeader,
		CustomFooter:         &customFooter,
	})
	if err != nil {
		t.Fatalf("更新外观设置: %v", err)
	}

	if appearance.DefaultTheme != service.ThemeDark || appearance.CardDensity != service.CardDensityDense {
		t.Errorf("外观设置未生效: %+v", appearance)
	}
	if appearance.SidebarWidth != service.SidebarWidthWide {
		t.Errorf("侧边栏宽度 = %q，期望 %q", appearance.SidebarWidth, service.SidebarWidthWide)
	}
	if appearance.ContentWidth != service.ContentWidthFull {
		t.Errorf("内容宽度 = %q，期望 %q", appearance.ContentWidth, service.ContentWidthFull)
	}
	if appearance.SubCategoryLayout != service.SubCategoryLayoutTabs {
		t.Errorf("二级分类展示方式 = %q，期望 %q", appearance.SubCategoryLayout, service.SubCategoryLayoutTabs)
	}
	if appearance.CategoryInitialState != service.CategoryInitialStateCollapsed || !appearance.CategoryAccordion {
		t.Errorf("分类展开配置未生效: %+v", appearance)
	}
	if appearance.SearchEnabled {
		t.Errorf("搜索开关未生效: %+v", appearance)
	}
	if appearance.SearchEngine != 1 {
		t.Errorf("默认搜索引擎 = %d，期望 1", appearance.SearchEngine)
	}
	if len(appearance.SearchEngines) != 2 || appearance.SearchEngines[0].Name != "谷歌" ||
		appearance.SearchEngines[0].URL != "https://www.google.com/search?q=" {
		t.Errorf("搜索引擎未归一化: %+v", appearance.SearchEngines)
	}
	if appearance.Announcement != "内部导航 仅限 办公网访问" || appearance.FooterText != footer {
		t.Errorf("公告与页脚文案未生效: %q / %q", appearance.Announcement, appearance.FooterText)
	}
	if appearance.CustomCSS != customCSS {
		t.Errorf("自定义样式未生效: %q", appearance.CustomCSS)
	}
	if appearance.CustomHeader != customHeader || appearance.CustomFooter != customFooter {
		t.Errorf("自定义页头页脚未生效: %q / %q", appearance.CustomHeader, appearance.CustomFooter)
	}

	public := svc.GetPublicSite()
	if public.DefaultTheme != appearance.DefaultTheme || public.SidebarWidth != appearance.SidebarWidth ||
		public.ContentWidth != appearance.ContentWidth ||
		public.CustomHeader != appearance.CustomHeader || public.CustomFooter != appearance.CustomFooter {
		t.Errorf("公开站点未反映外观设置: %+v", public)
	}
}

func TestAppearanceLogoModeSetting(t *testing.T) {
	svc, _ := newTestService(t)

	for _, mode := range []string{
		service.LogoModeTextOnly,
		service.LogoModeIconText,
	} {
		appearance, err := svc.UpdateAppearanceSettings(service.UpdateAppearanceSettingsInput{LogoMode: &mode})
		if err != nil {
			t.Fatalf("更新 Logo 展示方式 %q: %v", mode, err)
		}
		if appearance.LogoMode != mode || svc.GetPublicSite().LogoMode != mode {
			t.Errorf("模式 %q 未生效: 写入 %q，公开 %q", mode, appearance.LogoMode, svc.GetPublicSite().LogoMode)
		}
	}
}

func TestAppearanceImageLogoModeRequiresAndFollowsLogo(t *testing.T) {
	svc, _ := newTestService(t)
	image := service.LogoModeImage

	if _, err := svc.UpdateAppearanceSettings(service.UpdateAppearanceSettingsInput{LogoMode: &image}); !errors.Is(err, service.ErrInvalidSetting) {
		t.Fatalf("未上传图片时应拒绝图片模式，实际 %v", err)
	}

	if _, err := svc.SaveLogo(samplePNG, "logo.png"); err != nil {
		t.Fatalf("保存 Logo: %v", err)
	}
	appearance, err := svc.UpdateAppearanceSettings(service.UpdateAppearanceSettingsInput{LogoMode: &image})
	if err != nil {
		t.Fatalf("上传图片后启用图片模式: %v", err)
	}
	if appearance.LogoMode != image || appearance.LogoURL == nil {
		t.Errorf("图片模式未生效: %+v", appearance)
	}

	if err := svc.RemoveLogo(); err != nil {
		t.Fatalf("移除 Logo: %v", err)
	}
	got := svc.GetAppearanceSettings()
	if got.LogoMode != service.LogoModeIconText || got.LogoURL != nil {
		t.Errorf("移除图片后应回退图标加文字: 模式 %q，Logo %v", got.LogoMode, got.LogoURL)
	}
}

func TestAppearanceLogoTextSetting(t *testing.T) {
	svc, _ := newTestService(t)
	logoText := " 阿蛮导航 "

	appearance, err := svc.UpdateAppearanceSettings(service.UpdateAppearanceSettingsInput{LogoText: &logoText})
	if err != nil {
		t.Fatalf("更新标识文字: %v", err)
	}
	if appearance.LogoText != "阿蛮导航" {
		t.Errorf("标识文字 = %q，期望 %q", appearance.LogoText, "阿蛮导航")
	}
	if got := svc.GetPublicSite(); got.LogoText != "阿蛮导航" || got.Name != "NextNav" {
		t.Errorf("标识文字未与站点标题分离: 标题 %q，标识 %q", got.Name, got.LogoText)
	}

	empty := ""
	if _, err := svc.UpdateAppearanceSettings(service.UpdateAppearanceSettingsInput{LogoText: &empty}); err != nil {
		t.Fatalf("清空标识文字: %v", err)
	}
	if got := svc.GetAppearanceSettings().LogoText; got != "NextNav" {
		t.Errorf("清空后标识文字 = %q，期望 %q", got, "NextNav")
	}
}

func TestAppearanceCardDensityLooseSetting(t *testing.T) {
	svc, _ := newTestService(t)
	density := service.CardDensityLoose

	appearance, err := svc.UpdateAppearanceSettings(service.UpdateAppearanceSettingsInput{CardDensity: &density})
	if err != nil {
		t.Fatalf("更新宽松密度: %v", err)
	}
	if appearance.CardDensity != density || svc.GetPublicSite().CardDensity != density {
		t.Errorf("宽松密度未生效: 写入 %q，公开 %q", appearance.CardDensity, svc.GetPublicSite().CardDensity)
	}
}

func TestAppearanceSettingsDefaults(t *testing.T) {
	svc, _ := newTestService(t)
	appearance := svc.GetAppearanceSettings()

	if appearance.DefaultTheme != service.ThemeSystem {
		t.Errorf("默认主题 = %q，期望 %q", appearance.DefaultTheme, service.ThemeSystem)
	}
	if appearance.LogoMode != service.LogoModeIconText {
		t.Errorf("Logo 展示方式 = %q，期望 %q", appearance.LogoMode, service.LogoModeIconText)
	}
	if appearance.LogoText != "NextNav" {
		t.Errorf("标识文字 = %q，期望 %q", appearance.LogoText, "NextNav")
	}
	if appearance.CardDensity != service.CardDensityComfortable {
		t.Errorf("卡片间距 = %q，期望 %q", appearance.CardDensity, service.CardDensityComfortable)
	}
	if appearance.SidebarWidth != service.SidebarWidthNormal {
		t.Errorf("侧边栏宽度 = %q，期望 %q", appearance.SidebarWidth, service.SidebarWidthNormal)
	}
	if appearance.ContentWidth != service.ContentWidthNormal {
		t.Errorf("内容宽度 = %q，期望 %q", appearance.ContentWidth, service.ContentWidthNormal)
	}
	if appearance.SubCategoryLayout != service.SubCategoryLayoutStack {
		t.Errorf("二级分类展示方式 = %q，期望 %q", appearance.SubCategoryLayout, service.SubCategoryLayoutStack)
	}
	if appearance.CategoryInitialState != service.CategoryInitialStateExpanded || appearance.CategoryAccordion {
		t.Errorf("分类展开配置默认值不正确: %+v", appearance)
	}
	if appearance.HideCategoryIcons {
		t.Errorf("分类图标默认应展示: %+v", appearance)
	}
	if !appearance.SearchEnabled {
		t.Errorf("搜索开关默认值不正确: %+v", appearance)
	}
	if len(appearance.SearchEngines) == 0 {
		t.Error("未配置时应返回内置搜索引擎")
	}
	if appearance.SearchEngine != 0 {
		t.Errorf("默认搜索引擎 = %d，期望 0", appearance.SearchEngine)
	}
	if appearance.MobileLayout != service.MobileLayoutCards || appearance.MobileTileColumns != 5 {
		t.Errorf("移动端默认展示配置不正确: %+v", appearance)
	}
	if !appearance.MobileSearchEnabled || appearance.MobileSearchPosition != service.MobileSearchPositionHero {
		t.Errorf("移动端搜索栏默认配置不正确: %+v", appearance)
	}
	if appearance.MobileAnnouncementEnabled {
		t.Errorf("移动端公告默认应关闭: %+v", appearance)
	}
	if len(appearance.MobileHiddenCategoryIDs) != 0 {
		t.Errorf("移动端隐藏分类默认应为空: %+v", appearance)
	}
}

func TestAppearanceHideCategoryIcons(t *testing.T) {
	svc, _ := newTestService(t)

	hidden := true
	appearance, err := svc.UpdateAppearanceSettings(service.UpdateAppearanceSettingsInput{
		HideCategoryIcons: &hidden,
	})
	if err != nil {
		t.Fatalf("隐藏分类图标: %v", err)
	}
	if !appearance.HideCategoryIcons {
		t.Errorf("外观设置未反映隐藏分类图标: %+v", appearance)
	}
	if !svc.GetPublicSite().HideCategoryIcons {
		t.Error("公开站点未反映隐藏分类图标")
	}

	shown := false
	appearance, err = svc.UpdateAppearanceSettings(service.UpdateAppearanceSettingsInput{
		HideCategoryIcons: &shown,
	})
	if err != nil {
		t.Fatalf("恢复分类图标: %v", err)
	}
	if appearance.HideCategoryIcons || svc.GetPublicSite().HideCategoryIcons {
		t.Errorf("恢复展示后仍有残留: %+v", appearance)
	}
}

func TestAppearanceSettingsValidation(t *testing.T) {
	svc, _ := newTestService(t)

	badTheme := "blue"
	badLogoMode := "banner"
	longLogoText := strings.Repeat("a", 33)
	badDensity := "wide"
	badSidebarWidth := "huge"
	badContentWidth := "huge"
	badSubLayout := "carousel"
	badCategoryState := "hidden"
	tooMany := make([]service.SearchEngineDTO, 9)
	for i := range tooMany {
		tooMany[i] = service.SearchEngineDTO{Name: "引擎", URL: "https://example.com/?q="}
	}
	badURL := []service.SearchEngineDTO{{Name: "示例", URL: "ftp://example.com/?q="}}
	duplicate := []service.SearchEngineDTO{
		{Name: "示例", URL: "https://example.com/?q="},
		{Name: "示例二", URL: "https://example.com/?q="},
	}
	outOfRange := 5
	longText := strings.Repeat("a", 201)
	longAnnouncement := strings.Repeat("a", 501)
	oversizedCode := strings.Repeat("a", 32*1024+1)
	badMobileLayout := "grid"
	mobileColumnsLow := 3
	mobileColumnsHigh := 6
	badSearchPosition := "middle"
	badCategoryID := []int64{0}
	tooManyCategories := make([]int64, 501)
	for i := range tooManyCategories {
		tooManyCategories[i] = int64(i + 1)
	}

	cases := []struct {
		name  string
		input service.UpdateAppearanceSettingsInput
	}{
		{"无效主题", service.UpdateAppearanceSettingsInput{DefaultTheme: &badTheme}},
		{"无效 Logo 展示方式", service.UpdateAppearanceSettingsInput{LogoMode: &badLogoMode}},
		{"标识文字过长", service.UpdateAppearanceSettingsInput{LogoText: &longLogoText}},
		{"无效密度", service.UpdateAppearanceSettingsInput{CardDensity: &badDensity}},
		{"无效侧边栏宽度", service.UpdateAppearanceSettingsInput{SidebarWidth: &badSidebarWidth}},
		{"无效内容宽度", service.UpdateAppearanceSettingsInput{ContentWidth: &badContentWidth}},
		{"无效二级分类展示方式", service.UpdateAppearanceSettingsInput{SubCategoryLayout: &badSubLayout}},
		{"无效分类初始状态", service.UpdateAppearanceSettingsInput{CategoryInitialState: &badCategoryState}},
		{"引擎过多", service.UpdateAppearanceSettingsInput{SearchEngines: &tooMany}},
		{"引擎地址协议", service.UpdateAppearanceSettingsInput{SearchEngines: &badURL}},
		{"引擎地址重复", service.UpdateAppearanceSettingsInput{SearchEngines: &duplicate}},
		{"引擎下标越界", service.UpdateAppearanceSettingsInput{SearchEngine: &outOfRange}},
		{"公告过长", service.UpdateAppearanceSettingsInput{Announcement: &longAnnouncement}},
		{"页脚过长", service.UpdateAppearanceSettingsInput{FooterText: &longText}},
		{"CSS 过大", service.UpdateAppearanceSettingsInput{CustomCSS: &oversizedCode}},
		{"页头 HTML 过大", service.UpdateAppearanceSettingsInput{CustomHeader: &oversizedCode}},
		{"页脚 HTML 过大", service.UpdateAppearanceSettingsInput{CustomFooter: &oversizedCode}},
		{"无效移动端展示模式", service.UpdateAppearanceSettingsInput{MobileLayout: &badMobileLayout}},
		{"移动端列数过小", service.UpdateAppearanceSettingsInput{MobileTileColumns: &mobileColumnsLow}},
		{"移动端列数过大", service.UpdateAppearanceSettingsInput{MobileTileColumns: &mobileColumnsHigh}},
		{"无效移动端搜索栏位置", service.UpdateAppearanceSettingsInput{MobileSearchPosition: &badSearchPosition}},
		{"非法隐藏分类 ID", service.UpdateAppearanceSettingsInput{MobileHiddenCategoryIDs: &badCategoryID}},
		{"隐藏分类过多", service.UpdateAppearanceSettingsInput{MobileHiddenCategoryIDs: &tooManyCategories}},
	}
	for _, tt := range cases {
		t.Run(tt.name, func(t *testing.T) {
			if _, err := svc.UpdateAppearanceSettings(tt.input); !errors.Is(err, service.ErrInvalidSetting) {
				t.Fatalf("期望 ErrInvalidSetting，实际 %v", err)
			}
		})
	}
}

func TestAppearanceMobileDisplaySettings(t *testing.T) {
	svc, _ := newTestService(t)

	layout := service.MobileLayoutTiles
	columns := 4
	searchDisabled := false
	position := service.MobileSearchPositionHero
	announcementEnabled := true
	hidden := []int64{3, 1, 3}

	appearance, err := svc.UpdateAppearanceSettings(service.UpdateAppearanceSettingsInput{
		MobileLayout:              &layout,
		MobileTileColumns:         &columns,
		MobileSearchEnabled:       &searchDisabled,
		MobileSearchPosition:      &position,
		MobileAnnouncementEnabled: &announcementEnabled,
		MobileHiddenCategoryIDs:   &hidden,
	})
	if err != nil {
		t.Fatalf("更新移动端设置: %v", err)
	}
	if appearance.MobileLayout != service.MobileLayoutTiles || appearance.MobileTileColumns != 4 {
		t.Errorf("移动端布局未生效: %+v", appearance)
	}
	if appearance.MobileSearchEnabled || appearance.MobileSearchPosition != service.MobileSearchPositionHero {
		t.Errorf("移动端搜索栏配置未生效: %+v", appearance)
	}
	if !appearance.MobileAnnouncementEnabled {
		t.Errorf("移动端公告开关未生效: %+v", appearance)
	}

	bare := service.MobileSearchPositionBare
	if appearance, err = svc.UpdateAppearanceSettings(service.UpdateAppearanceSettingsInput{MobileSearchPosition: &bare}); err != nil {
		t.Fatalf("设置顶部无品牌位置: %v", err)
	}
	if appearance.MobileSearchPosition != service.MobileSearchPositionBare {
		t.Errorf("顶部无品牌位置未生效: %+v", appearance)
	}
	if len(appearance.MobileHiddenCategoryIDs) != 2 || appearance.MobileHiddenCategoryIDs[0] != 3 {
		t.Errorf("隐藏分类未去重: %+v", appearance.MobileHiddenCategoryIDs)
	}

	emptyCategories := []int64{}
	appearance, err = svc.UpdateAppearanceSettings(service.UpdateAppearanceSettingsInput{
		MobileHiddenCategoryIDs: &emptyCategories,
	})
	if err != nil {
		t.Fatalf("清空移动端隐藏分类: %v", err)
	}
	if appearance.MobileHiddenCategoryIDs == nil {
		t.Errorf("清空后应返回空数组而非 nil: %+v", appearance)
	}
	if len(appearance.MobileHiddenCategoryIDs) != 0 {
		t.Errorf("清空后仍有残留: %+v", appearance)
	}
	if svc.GetPublicSite().MobileLayout != service.MobileLayoutTiles {
		t.Error("公开站点应保留移动端展示模式")
	}
}

func TestUpdateAppearanceSettingsReturnsWriteError(t *testing.T) {
	svc, st := newTestService(t)
	if err := st.Close(); err != nil {
		t.Fatalf("关闭数据库: %v", err)
	}

	theme := service.ThemeDark
	if _, err := svc.UpdateAppearanceSettings(service.UpdateAppearanceSettingsInput{DefaultTheme: &theme}); err == nil {
		t.Fatal("数据库不可用时 UpdateAppearanceSettings 应返回错误")
	}
}
