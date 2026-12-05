/**
 * BobMath — math utilities: distance, collision detection, random helpers.
 *
 * Ported from okgame C++ Utility/BobMath.h (Math class + free function r()).
 *
 * The C++ `Math` class is renamed `BobMath` in TS to avoid shadowing the global
 * `Math` object. All methods are static, matching the C++ call sites.
 * `r(lessthan)` is a free function in C++; exported here as a standalone function.
 */

/** Random integer in [0, lessthan). Matches C++ free function `r(int lessthan)`. */
export function r(lessthan: number): number {
    return Math.floor(Math.random() * lessthan);
}

export class BobMath {
    // ============================================================
    // Distance
    // ============================================================

    static distanceInt(x1: number, y1: number, x2: number, y2: number): number {
        const dx = x2 - x1;
        const dy = y2 - y1;
        return Math.round(Math.sqrt(dx * dx + dy * dy));
    }

    static distanceFloat(x1: number, y1: number, x2: number, y2: number): number {
        const dx = x2 - x1;
        const dy = y2 - y1;
        return Math.sqrt(dx * dx + dy * dy);
    }

    // ============================================================
    // Collision detection (touching = overlapping within tolerance)
    // ============================================================

    /** Point touching point — distance-based collision. */
    static isXYTouchingXY(x: number, y: number, x2: number, y2: number): boolean {
        return x === x2 && y === y2;
    }

    /** Rect (left,top,right,bottom) touching point (x,y). */
    static isXYXYTouchingXY(left: number, top: number, right: number, bottom: number, x: number, y: number): boolean {
        return x >= left && x <= right && y >= top && y <= bottom;
    }

    /** Point (x,y) touching rect (left,top,right,bottom). */
    static isXYTouchingXYXY(x: number, y: number, left: number, top: number, right: number, bottom: number): boolean {
        return BobMath.isXYXYTouchingXY(left, top, right, bottom, x, y);
    }

    /** Rect touching rect — axis-aligned bounding box overlap. */
    static isXYXYTouchingXYXY(
        myLeft: number, myTop: number, myRight: number, myBottom: number,
        left: number, top: number, right: number, bottom: number,
    ): boolean {
        return myLeft <= right && myRight >= left && myTop <= bottom && myBottom >= top;
    }

    // ============================================================
    // Collision detection with tolerance (amt)
    // ============================================================

    static isXYTouchingXYByAmount(x: number, y: number, x2: number, y2: number, amt: number): boolean {
        return Math.abs(x - x2) <= amt && Math.abs(y - y2) <= amt;
    }

    static isXYXYTouchingXYByAmount(left: number, top: number, right: number, bottom: number, x: number, y: number, amt: number): boolean {
        return x >= left - amt && x <= right + amt && y >= top - amt && y <= bottom + amt;
    }

    static isXYTouchingXYXYByAmount(x: number, y: number, left: number, top: number, right: number, bottom: number, amt: number): boolean {
        return BobMath.isXYXYTouchingXYByAmount(left, top, right, bottom, x, y, amt);
    }

    static isXYXYTouchingXYXYByAmount(
        myLeft: number, myTop: number, myRight: number, myBottom: number,
        left: number, top: number, right: number, bottom: number,
        amt: number,
    ): boolean {
        return myLeft - amt <= right && myRight + amt >= left && myTop - amt <= bottom && myBottom + amt >= top;
    }

    // ============================================================
    // Random helpers
    // ============================================================

    /** Random in [0, 1). Matches C++ `random()`. */
    static random(): number {
        return Math.random();
    }

    /** Random float in [0, 1). Matches C++ `randomFloat()`. */
    static randomFloat(): number {
        return Math.random();
    }

    /** Random integer (unbounded). Matches C++ `randomInt()`. */
    static randomInt(): number {
        return Math.floor(Math.random() * 2147483647);
    }

    /** Random integer in [0, n). Matches C++ `randLessThan(n)`. */
    static randLessThan(n: number): number {
        return Math.floor(Math.random() * n);
    }

    /** Random integer in [0, n] inclusive. Matches C++ `randUpToIncluding(n)`. */
    static randUpToIncluding(n: number): number {
        return Math.floor(Math.random() * (n + 1));
    }
}
