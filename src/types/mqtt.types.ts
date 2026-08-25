export type ConfigurationDeliveryStatus = 'PUBLISHED' | 'NOT_CONNECTED' | 'FAILED';
export interface ConfigurationDelivery { status: ConfigurationDeliveryStatus; topic: string; error?: string }
