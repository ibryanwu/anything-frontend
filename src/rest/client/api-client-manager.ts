import axios, { AxiosInstance } from 'axios';
import Cookies from 'js-cookie';
import { AUTH_TOKEN_KEY } from '../../lib/constants';
import { unwrapApiResponseBody } from './unwrap-api-response';

export class ApiClientManager {
  private static clients = new Map<string, AxiosInstance>();
  private static configs = new Map<string, any>();

  // 注册新的 API 服务
  static registerService(
    name: string,
    config: {
      baseURL: string;
      timeout?: number;
      headers?: Record<string, string>;
      interceptors?: {
        request?: (config: any) => any;
        response?: (response: any) => any;
        error?: (error: any) => any;
      };
    }
  ) {
    const client = axios.create({
      baseURL: config.baseURL,
      timeout: config.timeout || 5000000,
      headers: {
        'Content-Type': 'application/json',
        ...config.headers
      }
    });

    // 添加通用拦截器
    this.addCommonInterceptors(client);

    // 添加自定义拦截器
    if (config.interceptors) {
      if (config.interceptors.request) {
        client.interceptors.request.use(config.interceptors.request);
      }
      if (config.interceptors.response) {
        client.interceptors.response.use(config.interceptors.response);
      }
      if (config.interceptors.error) {
        client.interceptors.response.use(response => response, config.interceptors.error);
      }
    }

    this.clients.set(name, client);
    this.configs.set(name, config);

    return client;
  }

  private static addCommonInterceptors(client: AxiosInstance) {
    // 请求拦截器
    client.interceptors.request.use((config: any) => {
      const token = Cookies.get(AUTH_TOKEN_KEY);
      config.headers = {
        ...config.headers,
        Authorization: `Bearer ${token ? token : ''}`
      };
      return config;
    });

    // 响应拦截器：解包 ApiResponseDto（与主 HttpClient 一致）
    client.interceptors.response.use(
      response => {
        if (response.config.responseType === 'blob' || response.config.responseType === 'arraybuffer') {
          return response;
        }
        try {
          response.data = unwrapApiResponseBody(response.data);
        } catch (err) {
          return Promise.reject(err);
        }
        return response;
      },
      function (error) {
        if (error.response && error.response.status === 401) {
          if (typeof window !== 'undefined') {
            void import('@/services/chat').then(({ endChatSession }) => {
              endChatSession();
            });
          } else {
            Cookies.remove(AUTH_TOKEN_KEY);
          }
        }
        return Promise.reject(error);
      }
    );
  }

  // 获取已注册的客户端
  static getClient(name: string) {
    if (!this.clients.has(name)) {
      throw new Error(`API client '${name}' not registered`);
    }
    return this.clients.get(name)!;
  }

  // 获取connectwise 的客户端
  static getMainClient() {
    return this.getClient('main');
  }

  // 获取quotation 等 services 的客户端
  static getServicesClient() {
    return this.getClient('services');
  }
  // ------------------------------------------------------------
  // 以下添加新的微服务客户端
  // ------------------------------------------------------------

  // 获取所有注册的服务名称
  static getRegisteredServices() {
    return Array.from(this.clients.keys());
  }

  // 移除服务
  static removeService(name: string) {
    this.clients.delete(name);
    this.configs.delete(name);
  }
}
