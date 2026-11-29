package service

import (
	"context"
	"net/http"
)

func newFetchRequest(ctx context.Context, method, rawURL, userAgent, accept string) (*http.Request, error) {
	req, err := http.NewRequestWithContext(ctx, method, rawURL, nil)
	if err != nil {
		return nil, err
	}
	if userAgent != "" {
		req.Header.Set("User-Agent", userAgent)
	}
	if accept != "" {
		req.Header.Set("Accept", accept)
	}
	return req, nil
}

func extractIconHref(bodyStr string) string {
	hrefs := extractIconHrefs(bodyStr, 1)
	if len(hrefs) == 0 {
		return ""
	}
	return hrefs[0]
}
