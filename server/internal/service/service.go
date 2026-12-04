package service

import (
	"errors"
	"net/http"
	"sync"
	"time"

	"nextnav/internal/store"
)

var (
	ErrNotFound             = errors.New("not found")
	ErrDuplicateLink        = errors.New("duplicate link in category")
	ErrInvalidParent        = errors.New("invalid parent category")
	ErrBadCredentials       = errors.New("bad credentials")
	ErrLinkExistsInCategory = errors.New("links exist in category")
	ErrSubcategoriesExist   = errors.New("subcategories exist")
	ErrSelfParent           = errors.New("cannot set self as parent")
	ErrAlreadyRunning       = errors.New("already running")
	ErrInvalidIconPath      = errors.New("invalid icon path")
	ErrLoginRequired        = errors.New("login required")
	ErrWeakPassword         = errors.New("password is too short")
	ErrInvalidUsername      = errors.New("invalid admin username")
)

type Service struct {
	store         *store.Store
	cookieKeyMu   sync.RWMutex
	cookieKey     []byte
	fetchMu       sync.RWMutex
	fetchSettings FetchSettingsDTO
	fetchPolicy   FetchPolicy
	fetchClient   *http.Client
	faviconMu     sync.Mutex
	faviconFetch  map[string]*faviconFetch
	checkMu       sync.Mutex
	checkSpec     string
	checkDur      time.Duration
	checkOn       bool
	checkReload   chan struct{}
	update        updateState
}

func New(st *store.Store) *Service {
	svc := &Service{
		store:        st,
		checkReload:  make(chan struct{}, 1),
		faviconFetch: make(map[string]*faviconFetch),
	}
	svc.applyFetchSettings()
	svc.initCookieKey()
	return svc
}

func (s *Service) Store() *store.Store {
	return s.store
}

func (s *Service) DataDir() string {
	return s.store.DataDir
}
