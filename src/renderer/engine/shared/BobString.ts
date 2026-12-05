/**
 * BobString — string utilities: startsWith, indexOf, substring.
 *
 * Ported from okgame C++ Utility/BobString.h (String class extending std::string).
 *
 * The C++ `String` class extends `std::string` and adds `startsWith`/`indexOf`/`substring`.
 * In modern JS these are native `String.prototype` methods, so this class is a thin
 * static utility layer for call-site parity with the C++/Java codebase.
 */

export class BobString {
    /** Static prefix check — matches C++ `String::startsWith(doesThisStart, withThis)`. */
    static startsWith(doesThisStart: string, withThis: string): boolean {
        return doesThisStart.startsWith(withThis);
    }

    /** Instance-style prefix check for call-site parity. */
    static startsWithInstance(s: string, withThis: string): boolean {
        return s.startsWith(withThis);
    }

    /** Index of substring (-1 if not found). Matches C++ `String::indexOf(s)`. */
    static indexOf(s: string, search: string): number {
        return s.indexOf(search);
    }

    /** Substring from pos to end. Matches C++ `String::substring(pos)`. */
    static substring(s: string, pos: number): string {
        return s.substring(pos);
    }
}
