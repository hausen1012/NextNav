package service_test

import (
	"errors"
	"strings"
	"testing"

	"nextnav/internal/service"
)

func TestSiteBackgroundLightAndDark(t *testing.T) {
	svc, _ := newTestService(t)

	light, dark := "#ffffff", "#0f1114"
	if _, err := svc.UpdateSettings(service.UpdateSettingsInput{
		BackgroundLight: &light,
		BackgroundDark:  &dark,
	}); err != nil {
		t.Fatalf("更新背景色: %v", err)
	}

	site := svc.GetPublicSite()
	if site.BackgroundLight != light {
		t.Errorf("亮色背景 = %q，期望 %q", site.BackgroundLight, light)
	}
	if site.BackgroundDark != dark {
		t.Errorf("暗色背景 = %q，期望 %q", site.BackgroundDark, dark)
	}
}

func TestSiteSubtitleAndDescription(t *testing.T) {
	svc, _ := newTestService(t)
	subtitle := " 极简个人导航 "
	desc := "  我的个人常用导航站  "

	site, err := svc.UpdateSettings(service.UpdateSettingsInput{
		Subtitle:    &subtitle,
		Description: &desc,
	})
	if err != nil {
		t.Fatalf("更新站点文案: %v", err)
	}
	if site.Subtitle != "极简个人导航" || site.Description != "我的个人常用导航站" {
		t.Errorf("文案未生效: 副标题 %q，描述 %q", site.Subtitle, site.Description)
	}
	if got := svc.GetPublicSite(); got.Subtitle != site.Subtitle || got.Description != site.Description {
		t.Errorf("公开文案不一致: %+v", got)
	}
}

func TestSiteDisplayAndAccessSettings(t *testing.T) {
	svc, _ := newTestService(t)

	theme := service.ThemeDark
	density := service.CardDensityDense
	sidebarWidth := service.SidebarWidthWide
	subLayout := service.SubCategoryLayoutTabs
	categoryState := service.CategoryInitialStateCollapsed
	categoryAccordion := true
	searchEnabled := false
	searchEngine := 1
	announcement := "内部导航  仅限\n办公网访问"
	footer := "© 2026 某某团队"
	customCSS := ".nav-card { opacity: 0.9; }"
	customJS := "console.log('custom')"
	customHeader := "<div class=\"banner\">顶部</div>"
	customFooter := "<p>底部</p>"
	requireLogin := true
	engines := []service.SearchEngineDTO{
		{Name: " 谷歌 ", URL: " https://www.google.com/search?q= "},
		{Name: "维基", URL: "https://zh.wikipedia.org/w/index.php?search="},
	}

	site, err := svc.UpdateSettings(service.UpdateSettingsInput{
		DefaultTheme:         &theme,
		CardDensity:          &density,
		SidebarWidth:         &sidebarWidth,
		SubCategoryLayout:    &subLayout,
		CategoryInitialState: &categoryState,
		CategoryAccordion:    &categoryAccordion,
		SearchEnabled:        &searchEnabled,
		SearchEngines:        &engines,
		SearchEngine:         &searchEngine,
		Announcement:         &announcement,
		FooterText:           &footer,
		CustomCSS:            &customCSS,
		CustomJS:             &customJS,
		CustomHeader:         &customHeader,
		CustomFooter:         &customFooter,
		RequireLogin:         &requireLogin,
	})
	if err != nil {
		t.Fatalf("更新站点设置: %v", err)
	}

	if site.DefaultTheme != service.ThemeDark || site.CardDensity != service.CardDensityDense {
		t.Errorf("外观设置未生效: %+v", site)
	}
	if site.SidebarWidth != service.SidebarWidthWide {
		t.Errorf("侧边栏宽度 = %q，期望 %q", site.SidebarWidth, service.SidebarWidthWide)
	}
	if site.SubCategoryLayout != service.SubCategoryLayoutTabs {
		t.Errorf("二级分类展示方式 = %q，期望 %q", site.SubCategoryLayout, service.SubCategoryLayoutTabs)
	}
	if site.CategoryInitialState != service.CategoryInitialStateCollapsed || !site.CategoryAccordion {
		t.Errorf("分类展开配置未生效: %+v", site)
	}
	if site.SearchEnabled || !site.RequireLogin {
		t.Errorf("搜索开关或访问范围未生效: %+v", site)
	}
	if site.SearchEngine != 1 {
		t.Errorf("默认搜索引擎 = %d，期望 1", site.SearchEngine)
	}
	if len(site.SearchEngines) != 2 || site.SearchEngines[0].Name != "谷歌" ||
		site.SearchEngines[0].URL != "https://www.google.com/search?q=" {
		t.Errorf("搜索引擎未归一化: %+v", site.SearchEngines)
	}
	if site.Announcement != "内部导航 仅限 办公网访问" || site.FooterText != footer {
		t.Errorf("公告与页脚文案未生效: %q / %q", site.Announcement, site.FooterText)
	}
	if site.CustomCSS != customCSS || site.CustomJS != customJS {
		t.Errorf("自定义代码未生效: %q / %q", site.CustomCSS, site.CustomJS)
	}
	if site.CustomHeader != customHeader || site.CustomFooter != customFooter {
		t.Errorf("自定义页头页脚未生效: %q / %q", site.CustomHeader, site.CustomFooter)
	}
}

func TestCardDensityLooseSetting(t *testing.T) {
	svc, _ := newTestService(t)
	density := service.CardDensityLoose

	site, err := svc.UpdateSettings(service.UpdateSettingsInput{CardDensity: &density})
	if err != nil {
		t.Fatalf("更新宽松密度: %v", err)
	}
	if site.CardDensity != density || svc.GetPublicSite().CardDensity != density {
		t.Errorf("宽松密度未生效: 写入 %q，公开 %q", site.CardDensity, svc.GetPublicSite().CardDensity)
	}
}

func TestSiteSettingsDefaults(t *testing.T) {
	svc, _ := newTestService(t)
	site := svc.GetPublicSite()

	if site.DefaultTheme != service.ThemeSystem {
		t.Errorf("默认主题 = %q，期望 %q", site.DefaultTheme, service.ThemeSystem)
	}
	if site.CardDensity != service.CardDensityComfortable {
		t.Errorf("卡片密度 = %q，期望 %q", site.CardDensity, service.CardDensityComfortable)
	}
	if site.SidebarWidth != service.SidebarWidthNormal {
		t.Errorf("侧边栏宽度 = %q，期望 %q", site.SidebarWidth, service.SidebarWidthNormal)
	}
	if site.SubCategoryLayout != service.SubCategoryLayoutStack {
		t.Errorf("二级分类展示方式 = %q，期望 %q", site.SubCategoryLayout, service.SubCategoryLayoutStack)
	}
	if site.CategoryInitialState != service.CategoryInitialStateExpanded || site.CategoryAccordion {
		t.Errorf("分类展开配置默认值不正确: %+v", site)
	}
	if !site.SearchEnabled || site.RequireLogin {
		t.Errorf("搜索开关或访问范围默认值不正确: %+v", site)
	}
	if len(site.SearchEngines) == 0 {
		t.Error("未配置时应返回内置搜索引擎")
	}
	if site.SearchEngine != 0 {
		t.Errorf("默认搜索引擎 = %d，期望 0", site.SearchEngine)
	}
}

func TestSiteSettingsValidation(t *testing.T) {
	svc, _ := newTestService(t)

	badTheme := "blue"
	badDensity := "wide"
	badSidebarWidth := "huge"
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
	longSubtitle := strings.Repeat("a", 65)
	longAnnouncement := strings.Repeat("a", 501)
	oversizedCode := strings.Repeat("a", 32*1024+1)

	cases := []struct {
		name  string
		input service.UpdateSettingsInput
	}{
		{"无效主题", service.UpdateSettingsInput{DefaultTheme: &badTheme}},
		{"无效密度", service.UpdateSettingsInput{CardDensity: &badDensity}},
		{"无效侧边栏宽度", service.UpdateSettingsInput{SidebarWidth: &badSidebarWidth}},
		{"无效二级分类展示方式", service.UpdateSettingsInput{SubCategoryLayout: &badSubLayout}},
		{"无效分类初始状态", service.UpdateSettingsInput{CategoryInitialState: &badCategoryState}},
		{"引擎过多", service.UpdateSettingsInput{SearchEngines: &tooMany}},
		{"引擎地址协议", service.UpdateSettingsInput{SearchEngines: &badURL}},
		{"引擎地址重复", service.UpdateSettingsInput{SearchEngines: &duplicate}},
		{"引擎下标越界", service.UpdateSettingsInput{SearchEngine: &outOfRange}},
		{"副标题过长", service.UpdateSettingsInput{Subtitle: &longSubtitle}},
		{"描述过长", service.UpdateSettingsInput{Description: &longText}},
		{"公告过长", service.UpdateSettingsInput{Announcement: &longAnnouncement}},
		{"页脚过长", service.UpdateSettingsInput{FooterText: &longText}},
		{"CSS 过大", service.UpdateSettingsInput{CustomCSS: &oversizedCode}},
		{"脚本过大", service.UpdateSettingsInput{CustomJS: &oversizedCode}},
		{"页头 HTML 过大", service.UpdateSettingsInput{CustomHeader: &oversizedCode}},
		{"页脚 HTML 过大", service.UpdateSettingsInput{CustomFooter: &oversizedCode}},
	}
	for _, tt := range cases {
		t.Run(tt.name, func(t *testing.T) {
			if _, err := svc.UpdateSettings(tt.input); !errors.Is(err, service.ErrInvalidSetting) {
				t.Fatalf("期望 ErrInvalidSetting，实际 %v", err)
			}
		})
	}
}

func TestUpdateSettingsReturnsWriteError(t *testing.T) {
	svc, st := newTestService(t)
	if err := st.Close(); err != nil {
		t.Fatalf("关闭数据库: %v", err)
	}

	name := "写入失败"
	if _, err := svc.UpdateSettings(service.UpdateSettingsInput{Name: &name}); err == nil {
		t.Fatal("数据库不可用时 UpdateSettings 应返回错误")
	}
}
