import { PublicKey } from '@solana/web3.js';

export class ValidationUtil {
    /**
     * Validates if a string is a valid Solana public key
     */
    public static isValidPublicKey(value: string): boolean {
        try {
            new PublicKey(value);
            return true;
        } catch {
            return false;
        }
    }

    /**
     * Validates if a value is a positive number
     */
    public static isPositiveNumber(value: any): boolean {
        return typeof value === 'number' && value > 0 && isFinite(value);
    }

    /**
     * Validates if a value is a non-negative number
     */
    public static isNonNegativeNumber(value: any): boolean {
        return typeof value === 'number' && value >= 0 && isFinite(value);
    }

    /**
     * Validates if a value is a valid percentage (0-100)
     */
    public static isValidPercentage(value: any): boolean {
        return typeof value === 'number' && value >= 0 && value <= 100 && isFinite(value);
    }

    /**
     * Validates if a string is not empty
     */
    public static isNonEmptyString(value: any): boolean {
        return typeof value === 'string' && value.trim().length > 0;
    }

    /**
     * Validates if an object has required properties
     */
    public static hasRequiredProperties(obj: any, requiredProps: string[]): boolean {
        if (!obj || typeof obj !== 'object') {
            return false;
        }

        return requiredProps.every(prop => obj.hasOwnProperty(prop) && obj[prop] !== undefined);
    }

    /**
     * Validates if a value is a valid URL
     */
    public static isValidUrl(value: string): boolean {
        try {
            new URL(value);
            return true;
        } catch {
            return false;
        }
    }

    /**
     * Validates if a value is a valid email address
     */
    public static isValidEmail(value: string): boolean {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailRegex.test(value);
    }

    /**
     * Validates if a value is a valid integer
     */
    public static isValidInteger(value: any): boolean {
        return Number.isInteger(value) && isFinite(value);
    }

    /**
     * Validates if a value is a valid decimal number
     */
    public static isValidDecimal(value: any): boolean {
        return typeof value === 'number' && isFinite(value) && !Number.isInteger(value);
    }

    /**
     * Validates if a value is within a specified range
     */
    public static isInRange(value: number, min: number, max: number): boolean {
        return value >= min && value <= max;
    }

    /**
     * Validates if an array has a minimum length
     */
    public static hasMinLength(array: any[], minLength: number): boolean {
        return Array.isArray(array) && array.length >= minLength;
    }

    /**
     * Validates if an array has a maximum length
     */
    public static hasMaxLength(array: any[], maxLength: number): boolean {
        return Array.isArray(array) && array.length <= maxLength;
    }

    /**
     * Validates if a value is a valid timestamp (number representing milliseconds since epoch)
     */
    public static isValidTimestamp(value: any): boolean {
        return typeof value === 'number' && 
               isFinite(value) && 
               value > 0 && 
               value <= Date.now() + (365 * 24 * 60 * 60 * 1000); // Not more than 1 year in the future
    }

    /**
     * Validates if a value is a valid boolean
     */
    public static isValidBoolean(value: any): boolean {
        return typeof value === 'boolean';
    }

    /**
     * Validates if a value is a valid object (not null, not array, not primitive)
     */
    public static isValidObject(value: any): boolean {
        return value !== null && 
               typeof value === 'object' && 
               !Array.isArray(value);
    }

    /**
     * Validates if a value is a valid function
     */
    public static isValidFunction(value: any): boolean {
        return typeof value === 'function';
    }

    /**
     * Validates if a value is undefined or null
     */
    public static isNullOrUndefined(value: any): boolean {
        return value === null || value === undefined;
    }

    /**
     * Validates if a value is not undefined and not null
     */
    public static isNotNullOrUndefined(value: any): boolean {
        return value !== null && value !== undefined;
    }
}
