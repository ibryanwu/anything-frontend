# 多后端服务 API 客户端使用说明

## 概述

本客户端实现了多后端服务的统一管理，支持从不同的 API 端点获取数据。通过 `ApiClientManager` 统一管理所有后端服务，每个服务可以有独立的配置和拦截器。

## 架构设计

```
ApiClientManager (统一管理器)
├── main (主服务 - NEXT_PUBLIC_ENDPOINT_MAIN)
├── services (业务服务 - NEXT_PUBLIC_ENDPOINT_SERVICES)
├── analytics (分析服务 - 可扩展)
├── payment (支付服务 - 可扩展)
└── notification (通知服务 - 可扩展)
```

## 文件结构

```
src/rest/client/
├── api-client-manager.ts    # API 客户端管理器
├── http-client.ts          # HTTP 客户端基础类
├── index.ts                # 客户端统一入口
├── api-endpoints.ts        # API 端点配置
└── README.md               # 本说明文档
```

## 环境变量配置

在 `.env.local` 文件中配置后端服务地址：

```bash
# 主服务 API 地址
NEXT_PUBLIC_ENDPOINT_MAIN=https://api.main.com

# 业务服务 API 地址
NEXT_PUBLIC_ENDPOINT_SERVICES=https://api.services.com

# 可选：其他服务 API 地址
NEXT_PUBLIC_ENDPOINT_ANALYTICS=https://api.analytics.com
NEXT_PUBLIC_ENDPOINT_PAYMENT=https://api.payment.com
NEXT_PUBLIC_ENDPOINT_NOTIFICATION=https://api.notification.com
```

## 服务分配

### 使用主服务 (NEXT_PUBLIC_ENDPOINT_MAIN) 的模块：

- **ticket** - 工单相关功能
- **users** - 用户管理
- **auth** - 认证相关
- **log** - 日志功能
- **dashboard** - 仪表板

### 使用业务服务 (NEXT_PUBLIC_ENDPOINT_SERVICES) 的模块：

- **timeEntry** - 时间录入
- **utils** - 工具函数（如汇率）
- **quotation** - 报价相关
- **itemsManagement** - 物品管理
- **notes** - 笔记功能

## 基本使用

### 1. 导入客户端

```typescript
import client from '@/rest/client';

// 或者直接导入 HttpClient
import { HttpClient } from '@/rest/client/http-client';
```

### 2. 调用现有 API

```typescript
// 调用主服务 API（自动使用 NEXT_PUBLIC_ENDPOINT_MAIN）
const ticketData = await client.ticket.getTicketAgeAnalysis(params);
const userData = await client.users.me();

// 调用业务服务 API（自动使用 NEXT_PUBLIC_ENDPOINT_SERVICES）
const quotationData = await client.quotation.getQuotationData(params);
const exchangeRate = await client.utils.getExchangeRate(params);
```

### 3. 使用 HttpClient 直接调用

```typescript
// 从主服务获取数据
const mainData = await HttpClient.get('/api/main-endpoint', params);

// 从业务服务获取数据
const servicesData = await HttpClient.getFromService('services', '/api/services-endpoint', params);

// 向业务服务发送 POST 请求
const postResult = await HttpClient.postFromService('services', {
  url: '/api/create',
  data: payload
});
```

## 添加新的后端服务

### 步骤 1：注册新服务

在 `index.ts` 中添加服务注册：

```typescript
// 注册新的 API 服务
ApiClientManager.registerService('analytics', {
  baseURL: process.env.NEXT_PUBLIC_ENDPOINT_ANALYTICS || '',
  timeout: 10000, // 可选：设置超时时间
  headers: {
    // 可选：设置自定义请求头
    'X-Service-Type': 'analytics'
  }
});
```

### 步骤 2：添加便捷方法

在 `api-client-manager.ts` 中添加：

```typescript
export class ApiClientManager {
  // ... 现有代码 ...

  static getAnalyticsClient() {
    return this.getClient('analytics');
  }
}
```

### 步骤 3：创建新的模块

在 `index.ts` 的 `Client` 类中添加：

```typescript
class Client {
  // ... 现有模块 ...

  analytics = {
    getMetrics: (params: any) => {
      return HttpClient.getFromService<Response>('analytics', '/api/metrics', params);
    },
    postData: (data: any) => {
      return HttpClient.postFromService('analytics', {
        url: '/api/data',
        data: data
      });
    }
  };
}
```

### 步骤 4：添加环境变量

```bash
NEXT_PUBLIC_ENDPOINT_ANALYTICS=https://api.analytics.com
```

### 步骤 5：使用新服务

```typescript
const metrics = await client.analytics.getMetrics(params);
const result = await client.analytics.postData(data);
```

## 高级配置

### 自定义拦截器

```typescript
ApiClientManager.registerService('payment', {
  baseURL: process.env.NEXT_PUBLIC_ENDPOINT_PAYMENT || '',
  interceptors: {
    request: config => {
      // 自定义请求拦截器
      config.headers['X-Payment-Token'] = getPaymentToken();
      return config;
    },
    response: response => {
      // 自定义响应拦截器
      console.log('Payment API Response:', response);
      return response;
    },
    error: error => {
      // 自定义错误处理
      if (error.response?.status === 402) {
        // 处理支付失败
        handlePaymentFailure(error);
      }
      return Promise.reject(error);
    }
  }
});
```

### 服务特定配置

```typescript
ApiClientManager.registerService('notification', {
  baseURL: process.env.NEXT_PUBLIC_ENDPOINT_NOTIFICATION || '',
  timeout: 30000, // 通知服务使用更长的超时时间
  headers: {
    'Content-Type': 'application/json',
    'X-Notification-Key': process.env.NOTIFICATION_API_KEY
  }
});
```

## 错误处理

所有服务都包含统一的错误处理：

- **401 未授权**：自动清除认证 token
- **网络错误**：统一错误日志记录
- **自定义错误**：可通过拦截器配置特定错误处理

## 类型安全

支持 TypeScript 泛型，可以为不同服务定义不同的响应类型：

```typescript
interface AnalyticsResponse {
  metrics: {
    users: number;
    revenue: number;
  };
}

interface PaymentResponse {
  transactionId: string;
  status: 'success' | 'failed';
}

// 使用类型
const analyticsData = await HttpClient.getFromService<AnalyticsResponse>('analytics', '/api/metrics');
const paymentData = await HttpClient.getFromService<PaymentResponse>('payment', '/api/transaction');
```

## 最佳实践

### 1. 服务命名规范

- 使用小写字母和下划线
- 名称要清晰表达服务用途
- 避免使用特殊字符

### 2. 错误处理

- 为每个服务配置适当的错误处理逻辑
- 记录详细的错误信息用于调试
- 实现优雅的降级策略

### 3. 性能优化

- 为不同服务设置合适的超时时间
- 使用请求缓存减少重复请求
- 实现请求去重和合并

### 4. 监控和日志

- 记录每个服务的请求和响应时间
- 监控错误率和成功率
- 实现请求链路追踪

## 故障排除

### 常见问题

1. **服务注册失败**

   - 检查环境变量是否正确配置
   - 确认 baseURL 格式正确

2. **请求超时**

   - 调整服务的 timeout 配置
   - 检查网络连接状态

3. **认证失败**
   - 确认 token 是否有效
   - 检查请求头配置

### 调试技巧

```typescript
// 查看所有注册的服务
console.log('Registered services:', ApiClientManager.getRegisteredServices());

// 检查特定服务的配置
const client = ApiClientManager.getClient('services');
console.log('Services client config:', client.defaults);
```

## 更新日志

- **v1.0.0** - 初始版本，支持主服务和业务服务
- **v1.1.0** - 添加自定义拦截器支持
- **v1.2.0** - 增强错误处理和类型安全
