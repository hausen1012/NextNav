package service_test

import (
	"errors"
	"strings"
	"testing"

	"nextnav/internal/service"
)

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

func TestSiteAccessSettings(t *testing.T) {
	svc, _ := newTestService(t)

	openInNewTab := false
	requireLogin := true
	faviconService := "https://icons.example.com/{domain}.png"

	site, err := svc.UpdateSettings(service.UpdateSettingsInput{
		OpenInNewTab:      &openInNewTab,
		RequireLogin:      &requireLogin,
		FaviconServiceURL: &faviconService,
	})
	if err != nil {
		t.Fatalf("更新访问偏好: %v", err)
	}
	if site.RequireLogin != requireLogin || !svc.RequireLogin() {
		t.Errorf("整站登录开关未生效: %+v", site)
	}
	if site.OpenInNewTab {
		t.Errorf("链接打开方式未生效: %+v", site)
	}
	if site.FaviconServiceURL != faviconService {
		t.Errorf("图标服务地址 = %q，期望 %q", site.FaviconServiceURL, faviconService)
	}
}

func TestSiteSettingsValidation(t *testing.T) {
	svc, _ := newTestService(t)

	longSubtitle := strings.Repeat("a", 65)
	longText := strings.Repeat("a", 201)

	cases := []struct {
		name  string
		input service.UpdateSettingsInput
	}{
		{"副标题过长", service.UpdateSettingsInput{Subtitle: &longSubtitle}},
		{"描述过长", service.UpdateSettingsInput{Description: &longText}},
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
