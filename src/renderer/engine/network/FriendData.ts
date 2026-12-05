/**
 * FriendData — friend/social profile data synchronized from the server.
 *
 * Ported from okgame C++ Engine/network/UDPPeerConnection.h (FriendData class).
 *
 * Wire-format parity with the legacy engine: `encode(friendType)` produces the
 * pipe-delimited string used on the network, and `decode(s)` parses it back.
 * All fields are optional at decode time to handle partial server responses.
 */

/** Friend type constants — matches C++ UDPPeerConnection friend type enum. */
export const FriendType = {
    FACEBOOK: 0,
    USERNAME: 1,
    EMAIL: 2,
    ZIP: 3,
    ANON: 4,
} as const;

export type FriendTypeValue = (typeof FriendType)[keyof typeof FriendType];

export class FriendData {
    friendType: number = FriendType.ANON;

    userName = '';
    characterName = '???';
    characterAppearance = '';
    accountRank = 0;

    accountCreatedTime = 0;
    timesLoggedIn = 0;
    totalTimePlayed = 0;
    postalCode = '';
    countryName = '';
    isoCountryCode = '';
    placeName = '';
    stateName = '';
    lat = 0;
    lon = 0;

    miniGamesTimesPlayed = 0;
    miniGamesTimesBattled = 0;
    miniGamesTimesChallenged = 0;
    miniGamesTimesChallenger = 0;
    miniGamesTimesWon = 0;
    miniGamesTimesLost = 0;
    miniGamesTimesTied = 0;

    // Legacy social fields (kept for wire-format parity; unused in modern auth)
    facebookID = '';
    facebookEmail = '';
    facebookFirstName = '';
    facebookLastName = '';
    facebookGender = '';

    /**
     * Encode to the legacy pipe-delimited wire format.
     * Field order matches the C++ `encode()` method exactly.
     */
    encode(friendType: number): string {
        return [
            friendType,
            this.userName,
            this.characterName,
            this.characterAppearance,
            this.accountRank,
            this.accountCreatedTime,
            this.timesLoggedIn,
            this.totalTimePlayed,
            this.postalCode,
            this.countryName,
            this.isoCountryCode,
            this.placeName,
            this.stateName,
            this.lat,
            this.lon,
            this.miniGamesTimesPlayed,
            this.miniGamesTimesBattled,
            this.miniGamesTimesChallenged,
            this.miniGamesTimesChallenger,
            this.miniGamesTimesWon,
            this.miniGamesTimesLost,
            this.miniGamesTimesTied,
        ].join('|');
    }

    /**
     * Decode from the legacy pipe-delimited wire format.
     * Tolerates missing trailing fields for forward compatibility.
     */
    decode(s: string): void {
        const parts = s.split('|');
        if (parts.length < 1) return;
        this.friendType = Number.parseInt(parts[0] ?? '4', 10) || FriendType.ANON;
        this.userName = parts[1] ?? '';
        this.characterName = parts[2] ?? '???';
        this.characterAppearance = parts[3] ?? '';
        this.accountRank = Number.parseInt(parts[4] ?? '0', 10) || 0;
        this.accountCreatedTime = Number.parseInt(parts[5] ?? '0', 10) || 0;
        this.timesLoggedIn = Number.parseInt(parts[6] ?? '0', 10) || 0;
        this.totalTimePlayed = Number.parseInt(parts[7] ?? '0', 10) || 0;
        this.postalCode = parts[8] ?? '';
        this.countryName = parts[9] ?? '';
        this.isoCountryCode = parts[10] ?? '';
        this.placeName = parts[11] ?? '';
        this.stateName = parts[12] ?? '';
        this.lat = Number.parseFloat(parts[13] ?? '0') || 0;
        this.lon = Number.parseFloat(parts[14] ?? '0') || 0;
        this.miniGamesTimesPlayed = Number.parseInt(parts[15] ?? '0', 10) || 0;
        this.miniGamesTimesBattled = Number.parseInt(parts[16] ?? '0', 10) || 0;
        this.miniGamesTimesChallenged = Number.parseInt(parts[17] ?? '0', 10) || 0;
        this.miniGamesTimesChallenger = Number.parseInt(parts[18] ?? '0', 10) || 0;
        this.miniGamesTimesWon = Number.parseInt(parts[19] ?? '0', 10) || 0;
        this.miniGamesTimesLost = Number.parseInt(parts[20] ?? '0', 10) || 0;
        this.miniGamesTimesTied = Number.parseInt(parts[21] ?? '0', 10) || 0;
    }

    /**
     * Populate from a GameSave's user profile fields.
     * Mirrors C++ `initWithGameSave(GameSave& g)`.
     */
    initWithGameSave(g: {
        userID: number;
        userName?: string;
        characterName?: string;
        characterAppearance?: string;
    }): void {
        this.userName = g.userName ?? this.userName;
        this.characterName = g.characterName ?? this.characterName;
        this.characterAppearance = g.characterAppearance ?? this.characterAppearance;
    }
}
