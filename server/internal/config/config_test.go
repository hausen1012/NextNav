package config

import "testing"

func TestEnvBool(t *testing.T) {
	cases := []struct {
		name string
		raw  string
		def  bool
		want bool
	}{
		{"空值取默认", "", true, true},
		{"1 为真", "1", false, true},
		{"true 为真", "true", false, true},
		{"TRUE 为真", "TRUE", false, true},
		{"yes 为真", "Yes", false, true},
		{"0 为假", "0", true, false},
		{"false 为假", "false", true, false},
		{"任意其他值为假", "on", true, false},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			key := "NEXTNAV_TEST_BOOL"
			t.Setenv(key, c.raw)
			if got := envBool(key, c.def); got != c.want {
				t.Fatalf("envBool(%q=%q) = %v, want %v", key, c.raw, got, c.want)
			}
		})
	}
}

func TestLoadDebug(t *testing.T) {
	t.Setenv("DEBUG", "true")
	if !Load().Debug {
		t.Fatal("DEBUG=true 应开启调试")
	}

	t.Setenv("DEBUG", "false")
	if Load().Debug {
		t.Fatal("DEBUG=false 应关闭调试")
	}
}
