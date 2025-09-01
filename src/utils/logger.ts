import { LOG_LEVEL } from '../config';

export enum LogLevel {
    DEBUG = 'debug',
    INFO = 'info',
    WARN = 'warn',
    ERROR = 'error'
}

export class Logger {
    private static instance: Logger;
    private logLevel: LogLevel;

    private constructor() {
        this.logLevel = LOG_LEVEL as LogLevel;
    }

    public static getInstance(): Logger {
        if (!Logger.instance) {
            Logger.instance = new Logger();
        }
        return Logger.instance;
    }

    private shouldLog(level: LogLevel): boolean {
        const levels = [LogLevel.DEBUG, LogLevel.INFO, LogLevel.WARN, LogLevel.ERROR];
        const currentLevelIndex = levels.indexOf(this.logLevel);
        const messageLevelIndex = levels.indexOf(level);
        return messageLevelIndex >= currentLevelIndex;
    }

    private formatMessage(level: LogLevel, message: string, context?: string): string {
        const timestamp = new Date().toISOString();
        const levelEmoji = this.getLevelEmoji(level);
        const contextStr = context ? `[${context}]` : '';
        return `${levelEmoji} ${timestamp} ${level.toUpperCase()}${contextStr} ${message}`;
    }

    private getLevelEmoji(level: LogLevel): string {
        switch (level) {
            case LogLevel.DEBUG: return '🔍';
            case LogLevel.INFO: return 'ℹ️';
            case LogLevel.WARN: return '⚠️';
            case LogLevel.ERROR: return '❌';
            default: return '📝';
        }
    }

    public debug(message: string, context?: string): void {
        if (this.shouldLog(LogLevel.DEBUG)) {
            console.debug(this.formatMessage(LogLevel.DEBUG, message, context));
        }
    }

    public info(message: string, context?: string): void {
        // Only allow INFO logs from PriceManager (price + opportunity)
        if (context !== 'PriceManager') return;
        if (this.shouldLog(LogLevel.INFO)) {
            console.info(this.formatMessage(LogLevel.INFO, message, context));
        }
    }

    public warn(message: string, context?: string): void {
        // Suppress WARN logs except from PriceManager
        if (context !== 'PriceManager') return;
        if (this.shouldLog(LogLevel.WARN)) {
            console.warn(this.formatMessage(LogLevel.WARN, message, context));
        }
    }

    public error(message: string, error?: any, context?: string): void {
        if (this.shouldLog(LogLevel.ERROR)) {
            console.error(this.formatMessage(LogLevel.ERROR, message, context));
            if (error) {
                console.error('Error details:', error);
            }
        }
    }

    public setLogLevel(level: LogLevel): void {
        this.logLevel = level;
    }

    public getLogLevel(): LogLevel {
        return this.logLevel;
    }
}

// Export a singleton instance
export const logger = Logger.getInstance();
