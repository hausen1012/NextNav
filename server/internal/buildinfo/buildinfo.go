// Package buildinfo 提供构建期注入的版本信息。
package buildinfo

// Version 由构建命令通过 -ldflags "-X nextnav/internal/buildinfo.Version=..." 注入；
// 未注入时表示本地开发构建。
var Version = "dev"
