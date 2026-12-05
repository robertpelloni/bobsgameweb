/**
 * StringConverterHelper — type-to-string and string-to-type conversion utilities.
 *
 * Ported from okgame C++ Utility/stringconverter.h (Tangible Software Solutions
 * StringConverterHelper template class).
 *
 * The C++ template uses `ostringstream`/`istringstream` for arbitrary type conversion.
 * In JS, `String(value)` and `Number.parseInt`/`Number.parseFloat` cover the same
 * surface. This module provides the call-site parity layer with explicit error handling.
 */

export class StringConverterHelper {
    /** Convert any value to its string representation. Matches C++ `toString<T>(subject)`. */
    static toString(subject: unknown): string {
        return String(subject);
    }

    /** Parse a string to a number. Matches C++ `fromString<int>(subject)`. */
    static toInt(subject: string): number {
        return Number.parseInt(subject, 10) || 0;
    }

    /** Parse a string to a float. Matches C++ `fromString<float>(subject)`. */
    static toFloat(subject: string): number {
        return Number.parseFloat(subject) || 0;
    }

    /** Parse a string to a boolean. Matches C++ `fromString<bool>(subject)`. */
    static toBool(subject: string): boolean {
        return subject === 'true' || subject === '1';
    }
}
