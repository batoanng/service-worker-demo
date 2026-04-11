import axios, { type AxiosInstance, type CreateAxiosDefaults } from 'axios';

export function createApiClient(
  config: CreateAxiosDefaults = {},
): AxiosInstance {
  const {  headers, ...restConfig } = config;

  return axios.create({
    headers: {
      Accept: 'application/json',
      ...headers,
    },
    ...restConfig,
  });
}

export const apiClient = createApiClient();
