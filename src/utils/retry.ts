export interface RetryOptions {
    maxAttempts: number;
    baseDelay: number;
    maxDelay: number;
    backoffMultiplier: number;
    shouldRetry?: (error: any) => boolean;
}

export class RetryUtil {
    private static defaultOptions: RetryOptions = {
        maxAttempts: 3,
        baseDelay: 1000,
        maxDelay: 10000,
        backoffMultiplier: 2,
        shouldRetry: () => true
    };

    public static async execute<T>(
        operation: () => Promise<T>,
        options: Partial<RetryOptions> = {}
    ): Promise<T> {
        const config = { ...this.defaultOptions, ...options };
        let lastError: any;

        for (let attempt = 1; attempt <= config.maxAttempts; attempt++) {
            try {
                return await operation();
            } catch (error) {
                lastError = error;

                if (attempt === config.maxAttempts) {
                    throw error;
                }

                if (config.shouldRetry && !config.shouldRetry(error)) {
                    throw error;
                }

                const delay = this.calculateDelay(attempt, config);
                await this.delay(delay);
            }
        }

        throw lastError;
    }

    private static calculateDelay(attempt: number, options: RetryOptions): number {
        const delay = options.baseDelay * Math.pow(options.backoffMultiplier, attempt - 1);
        return Math.min(delay, options.maxDelay);
    }

    private static delay(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    public static shouldRetryOnNetworkError(error: any): boolean {
        // Retry on network-related errors
        const networkErrors = [
            'ECONNRESET',
            'ECONNREFUSED',
            'ENOTFOUND',
            'ETIMEDOUT',
            'ENETUNREACH'
        ];

        return networkErrors.some(code => 
            error.code === code || 
            error.message?.includes(code) ||
            error.message?.toLowerCase().includes('network')
        );
    }

    public static shouldRetryOnRateLimit(error: any): boolean {
        // Retry on rate limit errors
        return error.status === 429 || 
               error.message?.toLowerCase().includes('rate limit') ||
               error.message?.toLowerCase().includes('too many requests');
    }

    public static shouldRetryOnServerError(error: any): boolean {
        // Retry on 5xx server errors
        return error.status >= 500 && error.status < 600;
    }
}
