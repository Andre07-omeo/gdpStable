declare module 'cookie' {

    export function parse(
        value: string,
        options?: {
            decode?: (value: string) => string;
        }
    ): Record<string, string | undefined>;

    export function serialize(
        name: string,
        value: string,
        options?: {
            maxAge?: number;
            domain?: string;
            path?: string;
            expires?: Date;
            httpOnly?: boolean;
            secure?: boolean;
            sameSite?: boolean | 'lax' | 'strict' | 'none';
            encode?: (value: string) => string;
        }
    ): string;
}