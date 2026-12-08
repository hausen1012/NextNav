package service

import (
	"context"
	"crypto/tls"
	"errors"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"strings"
	"time"
)

var errBlockedOutboundAddress = errors.New("outbound address is not public")

type outboundResolver interface {
	LookupIPAddr(context.Context, string) ([]net.IPAddr, error)
}

type outboundDialFunc func(context.Context, string, string) (net.Conn, error)

type safeOutboundTransport struct {
	base http.RoundTripper
}

func (t safeOutboundTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	if err := validateOutboundURL(req.URL); err != nil {
		return nil, err
	}
	return t.base.RoundTrip(req)
}

func proxyRedacted(proxyURL *url.URL) string {
	if proxyURL == nil {
		return "direct"
	}
	return proxyURL.Redacted()
}

func newSafeHTTPClient(timeout time.Duration) *http.Client {
	policy := defaultFetchPolicy()
	policy.ClientTimeout = timeout
	return newSafeHTTPClientForPolicy(policy)
}

func newSafeHTTPClientForPolicy(policy FetchPolicy) *http.Client {
	dialer := &net.Dialer{Timeout: policy.DialTimeout, KeepAlive: policy.KeepAlive}
	return newSafeHTTPClientWithPolicy(policy, net.DefaultResolver, dialer.DialContext)
}

func newSafeHTTPClientWith(timeout time.Duration, resolver outboundResolver, dial outboundDialFunc) *http.Client {
	policy := defaultFetchPolicy()
	policy.ClientTimeout = timeout
	return newSafeHTTPClientWithPolicy(policy, resolver, dial)
}

func proxyFromPolicy(policy FetchPolicy) func(*http.Request) (*url.URL, error) {
	if policy.ProxyURL == nil {
		return nil
	}
	return http.ProxyURL(policy.ProxyURL)
}

func newSafeHTTPClientWithPolicy(policy FetchPolicy, resolver outboundResolver, dial outboundDialFunc) *http.Client {
	return newSafeHTTPClientWithOptions(policy, resolver, dial, policy.ClientTimeout, policy.MaxRedirects, policy.AllowPrivateFetch, nil)
}

// newSafeHTTPClientWithOptions 复用统一的出站安全 transport，允许各链路覆盖超时、跳转上限与传输配置。
// allowPrivate 按链路各自的管理端配置传入：健康检测默认允许内网，网页与图标抓取默认禁止。
func newSafeHTTPClientWithOptions(policy FetchPolicy, resolver outboundResolver, dial outboundDialFunc,
	timeout time.Duration, maxRedirects int, allowPrivate bool, configure func(*http.Transport)) *http.Client {
	transport := &http.Transport{
		Proxy:                 proxyFromPolicy(policy),
		DialContext:           safeOutboundDialContextWithPolicy(resolver, dial, policy),
		TLSHandshakeTimeout:   policy.TLSHandshakeTimeout,
		TLSClientConfig:       &tls.Config{InsecureSkipVerify: policy.InsecureSkipVerify},
		ResponseHeaderTimeout: policy.ResponseHeaderTimeout,
	}
	if allowPrivate || policy.ProxyURL != nil {
		// 代理地址由管理员配置，目标域名由代理解析；本地 DNS/IP 过滤不适用于代理连接。
		// 原始目标仍由 safeOutboundTransport 校验协议与重定向。
		transport.DialContext = dial
	}
	if configure != nil {
		configure(transport)
	}
	return &http.Client{
		Timeout: timeout,
		Transport: safeOutboundTransport{
			base: transport,
		},
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			if len(via) >= maxRedirects {
				return errors.New("too many redirects")
			}
			return validateOutboundURL(req.URL)
		},
	}
}

func validateOutboundURL(u *url.URL) error {
	if u == nil || u.Opaque != "" || u.Hostname() == "" {
		return errBlockedOutboundAddress
	}
	scheme := strings.ToLower(u.Scheme)
	if scheme != "http" && scheme != "https" {
		return errBlockedOutboundAddress
	}
	return nil
}

func safeOutboundDialContextWithPolicy(resolver outboundResolver, dial outboundDialFunc, policy FetchPolicy) func(context.Context, string, string) (net.Conn, error) {
	return func(ctx context.Context, network, address string) (net.Conn, error) {
		host, port, err := net.SplitHostPort(address)
		if err != nil {
			return nil, err
		}

		ips, err := resolver.LookupIPAddr(ctx, host)
		if err != nil {
			return nil, err
		}

		var lastErr error
		for _, ipAddr := range ips {
			if !isAllowedOutboundIP(host, ipAddr.IP, policy) {
				continue
			}
			conn, dialErr := dial(ctx, network, net.JoinHostPort(ipAddr.IP.String(), port))
			if dialErr == nil {
				return conn, nil
			}
			lastErr = dialErr
		}
		if lastErr != nil {
			return nil, lastErr
		}
		return nil, errBlockedOutboundAddress
	}
}

func isAllowedOutboundIP(host string, ip net.IP, policy FetchPolicy) bool {
	if isPublicOutboundIPWithPolicy(ip, policy) {
		return true
	}
	// 本地代理软件常用 fake-ip 段作为域名解析结果，拨号由代理接管；
	// 仅允许域名解析结果，不允许 URL 直接写死该地址。
	return net.ParseIP(host) == nil && isFakeOutboundIPWithPolicy(ip, policy)
}

func isFakeOutboundIPWithPolicy(ip net.IP, policy FetchPolicy) bool {
	addr, ok := netip.AddrFromSlice(ip)
	if !ok {
		return false
	}
	return policy.FakeIPPrefix.Contains(addr.Unmap())
}

func isPublicOutboundIP(ip net.IP) bool {
	return isPublicOutboundIPWithPolicy(ip, defaultFetchPolicy())
}

func isPublicOutboundIPWithPolicy(ip net.IP, policy FetchPolicy) bool {
	if ip == nil {
		return false
	}
	addr, ok := netip.AddrFromSlice(ip)
	if !ok {
		return false
	}
	addr = addr.Unmap()
	if !addr.IsValid() || !addr.IsGlobalUnicast() || addr.IsPrivate() || addr.IsLoopback() ||
		addr.IsLinkLocalUnicast() || addr.IsMulticast() {
		return false
	}
	for _, prefix := range policy.BlockedOutboundPrefixes {
		if prefix.Contains(addr) {
			return false
		}
	}
	return true
}
