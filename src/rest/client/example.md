# 添加新后端服务示例

## 快速添加支付服务

### 1. 添加环境变量

```bash
# .env.local
NEXT_PUBLIC_ENDPOINT_PAYMENT=https://api.payment.com
```

### 2. 初始化服务

```typescript
// src/rest/client/index.ts
ApiClientManager.registerService('payment', {
  baseURL: process.env.NEXT_PUBLIC_ENDPOINT_PAYMENT || ''
});
```

### 3. 立即使用

```typescript
const paymentResult = await HttpClient.postFromService('payment', {
  url: '/api/charge',
  data: { amount: 100, currency: 'USD' }
});
```

## 可选：自定义配置

```typescript
ApiClientManager.registerService('payment', {
  baseURL: process.env.NEXT_PUBLIC_ENDPOINT_PAYMENT || '',
  timeout: 30000, // 自定义超时
  headers: {
    // 自定义请求头
    'X-Payment-Key': 'special-key'
  }
});
```

## 总结

**环境变量 + 一行初始化 = 新后端服务立即可用！**
