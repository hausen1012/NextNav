package service

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/hex"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"strings"

	"nextnav/internal/auth"
)

const (
	apiTokenSettingKey = "api.token"
	apiTokenAlphabet   = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"

	// minAdminPasswordLen / maxAdminUsernameRunes 与初始化时的凭据规则保持一致。
	minAdminPasswordLen   = 8
	maxAdminUsernameRunes = 32
)

// normalizeAdminUsername 去除首尾空白并校验 1–32 字符。
func normalizeAdminUsername(raw string) (string, error) {
	name := strings.TrimSpace(raw)
	if name == "" || len([]rune(name)) > maxAdminUsernameRunes {
		return "", ErrInvalidUsername
	}
	return name, nil
}

// randomTokenBody 生成 n 位 base62 随机字符，拒绝采样保证均匀分布。
func randomTokenBody(n int) (string, error) {
	body := make([]byte, n)
	for i := 0; i < n; {
		var b [1]byte
		if _, err := rand.Read(b[:]); err != nil {
			return "", err
		}
		if b[0] >= 248 {
			continue
		}
		body[i] = apiTokenAlphabet[int(b[0])%len(apiTokenAlphabet)]
		i++
	}
	return string(body), nil
}

func (s *Service) CookieKey() []byte {
	s.cookieKeyMu.RLock()
	defer s.cookieKeyMu.RUnlock()
	key := make([]byte, len(s.cookieKey))
	copy(key, s.cookieKey)
	return key
}

func (s *Service) setCookieKey(key []byte) {
	s.cookieKeyMu.Lock()
	defer s.cookieKeyMu.Unlock()
	s.cookieKey = key
}

func (s *Service) cookieKeyPath() string {
	return filepath.Join(s.store.DataDir, ".cookie_key")
}

func (s *Service) initCookieKey() {
	keyFile := s.cookieKeyPath()
	if data, err := os.ReadFile(keyFile); err == nil {
		if raw, err := hex.DecodeString(strings.TrimSpace(string(data))); err == nil && len(raw) == 32 {
			s.setCookieKey(raw)
			return
		}
	}

	buf := make([]byte, 32)
	if _, err := rand.Read(buf); err != nil {
		panic(fmt.Errorf("generate cookie key: %w", err))
	}
	if err := writeCookieKeyFile(keyFile, buf); err != nil {
		panic(fmt.Errorf("persist cookie key: %w", err))
	}
	s.setCookieKey(buf)
}

func (s *Service) rotateCookieKey() error {
	key := make([]byte, 32)
	if _, err := rand.Read(key); err != nil {
		return fmt.Errorf("generate cookie key: %w", err)
	}
	if err := writeCookieKeyFile(s.cookieKeyPath(), key); err != nil {
		return fmt.Errorf("persist cookie key: %w", err)
	}
	s.setCookieKey(key)
	return nil
}

func writeCookieKeyFile(path string, key []byte) error {
	file, err := os.CreateTemp(filepath.Dir(path), ".cookie_key-*")
	if err != nil {
		return err
	}
	tempPath := file.Name()
	defer func() {
		_ = file.Close()
		_ = os.Remove(tempPath)
	}()

	if err := file.Chmod(0o600); err != nil {
		return err
	}
	if _, err := file.WriteString(hex.EncodeToString(key)); err != nil {
		return err
	}
	if err := file.Sync(); err != nil {
		return err
	}
	if err := file.Close(); err != nil {
		return err
	}
	return os.Rename(tempPath, path)
}

func (s *Service) InitAdmin(username, password string, seedSample bool) error {
	count, err := s.store.AdminCount()
	if err != nil {
		return err
	}
	if count > 0 {
		return nil
	}

	username, err = normalizeAdminUsername(username)
	if err != nil {
		return fmt.Errorf("admin username must be 1-%d characters", maxAdminUsernameRunes)
	}
	if len(password) < minAdminPasswordLen {
		return fmt.Errorf("admin password must be at least %d characters", minAdminPasswordLen)
	}

	hash, err := auth.HashPassword(password)
	if err != nil {
		return fmt.Errorf("hash password: %w", err)
	}

	if err := s.store.CreateAdmin(username, hash); err != nil {
		return fmt.Errorf("create admin: %w", err)
	}

	if seedSample {
		if err := s.store.SeedSample(); err != nil {
			slog.Error("seed sample data", "err", err)
			return fmt.Errorf("seed sample data: %w", err)
		}
	}
	return nil
}

func (s *Service) Authenticate(username, password string) (string, bool) {
	adm, err := s.store.GetAdmin()
	if err != nil {
		return "", false
	}
	if strings.EqualFold(adm.Username, username) && auth.VerifyPassword(adm.PasswordHash, password) {
		return adm.Username, true
	}
	return "", false
}

func (s *Service) GetAdminUsername() string {
	adm, err := s.store.GetAdmin()
	if err != nil {
		return "admin"
	}
	return adm.Username
}

func (s *Service) VerifyToken(token string) bool {
	stored := s.store.GetSetting(apiTokenSettingKey, "")
	return stored != "" && subtle.ConstantTimeCompare([]byte(token), []byte(stored)) == 1
}

// GetToken 返回当前明文令牌，未配置时返回空字符串。
func (s *Service) GetToken() string {
	return s.store.GetSetting(apiTokenSettingKey, "")
}

// GenerateToken 生成 32 字符明文令牌并写入 setting，返回令牌本身。
func (s *Service) GenerateToken() (string, error) {
	raw, err := randomTokenBody(32)
	if err != nil {
		return "", err
	}
	if err := s.store.SetSetting(apiTokenSettingKey, raw); err != nil {
		return "", err
	}
	return raw, nil
}

// RevokeToken 删除 setting 中的令牌。
func (s *Service) RevokeToken() error {
	return s.store.DeleteSetting(apiTokenSettingKey)
}

func (s *Service) UpdateAccount(currentPassword, newUsername, newPassword string) (string, error) {
	adm, err := s.store.GetAdmin()
	if err != nil {
		return "", err
	}
	if !auth.VerifyPassword(adm.PasswordHash, currentPassword) {
		return "", ErrBadCredentials
	}

	user := adm.Username
	if strings.TrimSpace(newUsername) != "" {
		user, err = normalizeAdminUsername(newUsername)
		if err != nil {
			return "", err
		}
	}

	if newPassword != "" && len(newPassword) < minAdminPasswordLen {
		return "", ErrWeakPassword
	}

	hash := adm.PasswordHash
	if newPassword != "" {
		h, err := auth.HashPassword(newPassword)
		if err != nil {
			return "", err
		}
		hash = h
	}

	var previousKey []byte
	if newPassword != "" {
		previousKey = s.CookieKey()
		if err := s.rotateCookieKey(); err != nil {
			return "", err
		}
	}

	if err := s.store.UpdateAdmin(user, hash); err != nil {
		if newPassword != "" {
			if restoreErr := writeCookieKeyFile(s.cookieKeyPath(), previousKey); restoreErr != nil {
				slog.Error("restore cookie key failed", "err", restoreErr)
			} else {
				s.setCookieKey(previousKey)
			}
		}
		return "", err
	}
	return user, nil
}
