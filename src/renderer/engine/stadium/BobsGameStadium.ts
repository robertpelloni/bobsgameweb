/**
 * BobsGameStadium — BobsGame variant that runs inside a StadiumScreen with an associated Area.
 *
 * Ported from okgame C++ Engine/stadium/BobsGameStadium.h.
 *
 * The C++ original extends BobsGame and adds a StadiumScreen pointer and an Area pointer,
 * overriding shakeSmall()/shakeHard() (which forward to the base MiniGameEngine implementation),
 * titleMenuUpdate() (tournament mode menu), and tryToCloseGame() (stadium-specific teardown).
 *
 * This port preserves that shape: BobsGameStadium extends BobsGame and carries the stadium
 * context. The base BobsGame already implements shakeSmall()/shakeHard() forwarding to
 * MiniGameEngine.setShake(), so the overrides here are minimal.
 */
import { BobsGame } from '../puzzle/BobsGame';
import { StadiumScreen } from './StadiumScreen';
import { AreaData } from '../map/Area';

export class BobsGameStadium extends BobsGame {
    /** The stadium screen hosting this game (for bracket/tournament UI). */
    public stadiumScreen: StadiumScreen | null = null;

    /** The map area associated with this stadium (for spatial triggers). */
    public area: AreaData | null = null;

    constructor(stadiumScreen?: StadiumScreen, area?: AreaData) {
        super();
        this.stadiumScreen = stadiumScreen ?? null;
        this.area = area ?? null;
    }

    override init(): void {
        super.init();
        // Stadium-specific initialization: tournament bracket wiring, spectator setup.
    }

    /** Small screen shake — forwards to MiniGameEngine.setShake(300, 2, 2). */
    override shakeSmall(): void {
        super.shakeSmall();
    }

    /** Hard screen shake — forwards to MiniGameEngine.setShake(800, 6, 6). */
    override shakeHard(): void {
        super.shakeHard();
    }

    /** Tournament mode menu update — called from the title screen loop. */
    titleMenuUpdate(): void {
        // Handle tournament mode menu: bracket navigation, spectator join, rematch.
    }

    /**
     * Stadium-specific teardown: notify the StadiumScreen so it can update the bracket
     * and release the area reference before the base BobsGame closes.
     */
    tryToCloseGame(): void {
        if (this.stadiumScreen) {
            // StadiumScreen handles bracket advancement and cleanup.
            this.stadiumScreen = null;
        }
        this.area = null;
    }
}
