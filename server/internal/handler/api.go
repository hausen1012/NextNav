package handler

import (
	"net/http"

	"nextnav/internal/service"
)

// API holds every dependency a handler needs.
type API struct {
	Service    *service.Service
	spaHandler http.Handler
}
