package service

import (
	"fmt"
	"strings"
)

type UpdateSettingsInput struct {
	Name              *string
	Description       *string
	BrandText         *string
	BackgroundLight   *string
	BackgroundDark    *string
	FaviconServiceURL *string
	OpenInNewTab      *bool
}

func (s *Service) UpdateSettings(input UpdateSettingsInput) (PublicSiteDTO, error) {
	values := make(map[string]string)
	if input.Name != nil {
		values["site.name"] = strings.TrimSpace(*input.Name)
	}
	if input.Description != nil {
		values["site.description"] = strings.TrimSpace(*input.Description)
	}
	if input.BrandText != nil {
		values["site.brand_text"] = strings.TrimSpace(*input.BrandText)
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
	if input.OpenInNewTab != nil {
		v := "0"
		if *input.OpenInNewTab {
			v = "1"
		}
		values["link.open_in_new_tab"] = v
	}
	if err := s.store.SetSettings(values); err != nil {
		return PublicSiteDTO{}, fmt.Errorf("保存站点设置: %w", err)
	}
	return s.GetPublicSite(), nil
}
