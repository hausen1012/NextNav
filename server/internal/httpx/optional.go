package httpx

import "encoding/json"

// Optional 记录 JSON 字段是否出现，用于区分字段缺失与显式 null。
type Optional[T any] struct {
	Set   bool
	Value *T
}

func (o *Optional[T]) UnmarshalJSON(data []byte) error {
	o.Set = true
	if string(data) == "null" {
		o.Value = nil
		return nil
	}
	var value T
	if err := json.Unmarshal(data, &value); err != nil {
		return err
	}
	o.Value = &value
	return nil
}

// ValueOrEmpty 返回字段值：显式 null 返回零值指针，字段缺失返回 nil。
// 调用方据此区分"不修改"与"清空"。
func (o Optional[T]) ValueOrEmpty() *T {
	if !o.Set {
		return nil
	}
	if o.Value != nil {
		return o.Value
	}
	return new(T)
}
