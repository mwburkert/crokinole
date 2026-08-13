import {
  aggregateStats,
  currentNightKey,
  gamesOnNight,
  nightBounds,
  nightsWithGames,
  playersOnNight,
  tiebreakRank,
  type PlayerStats,
} from "@crokinole/core";
import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";

import { useLiveGame, useStore, useVisibleGames } from "../../data/store";
import { Card, Empty, Loading, Money } from "../../ui/components";

interface Row extends PlayerStats {
  displayName: string;
  present: boolean;
  /** Played tonight, whether or not they're still here. */
  played: boolean;
}

/**
 * Daily standings (§3.5, route `/`).
 *
 * A "day" runs to 3am, so a game logged at 1am still counts toward the night it
 * was played on.
 *
 * Tap a row to mark someone in or out. That set drives the seat pickers on the
 * new-game screen, so you're never scrolling past people who aren't at the
 * table.
 */
export function LeaderboardScreen(): ReactNode {
  const games = useVisibleGames();
  const live = useLiveGame();
  const { players, presentIds, togglePresent, isLoading } = useStore();
  const [showAbsent, setShowAbsent] = useState(true);

  const tonight = currentNightKey();
  const nights = useMemo(() => {
    const withGames = nightsWithGames(games);
    return withGames[0] === tonight ? withGames : [tonight, ...withGames];
  }, [games, tonight]);

  const [index, setIndex] = useState(0);
  const viewing = nights[index] ?? tonight;
  const isTonight = viewing === tonight;

  const nightGames = useMemo(() => gamesOnNight(games, viewing), [games, viewing]);

  const rows = useMemo<Row[]>(() => {
    const { since, until } = nightBounds(viewing);
    const playedTonight = new Set(playersOnNight(games, viewing));
    const names = new Map(players.map((player) => [player.id, player.displayName]));

    // Past nights list only who actually played. Tonight lists every active
    // player so you can mark people in before their first game.
    const candidates = isTonight
      ? players.filter((player) => player.isActive).map((player) => player.id)
      : [...playedTonight];

    const stats = aggregateStats(games, {
      since,
      until,
      includePlayerIds: candidates,
    });

    return stats
      .filter((row) => candidates.includes(row.playerId))
      .map((row) => ({
        ...row,
        displayName: names.get(row.playerId) ?? "Unknown",
        present: isTonight ? presentIds.includes(row.playerId) : true,
        played: playedTonight.has(row.playerId),
      }))
      .sort(compare(viewing));
  }, [games, viewing, isTonight, presentIds, players]);

  // Someone who played and then went home still ranks on merit. Unchecking
  // "Show inactive" means "only the people actually playing tonight", so being
  // marked in is not enough to survive it — you're listed once you've played.
  // Early in a night that empties the list, which is why the box starts checked:
  // marking people in before the first game is the default view, not this one.
  const ranked = rows.filter((row) => row.played);
  const sittingOut = rows.filter((row) => !row.played);
  const visible = showAbsent ? [...ranked, ...sittingOut] : ranked;

  return (
    <div className="stack">
      <div className="daynav">
        <button
          type="button"
          className="daynav__btn"
          aria-label="Earlier night"
          disabled={index >= nights.length - 1}
          onClick={() => setIndex((current) => current + 1)}
        >
          ‹
        </button>
        <span className="daynav__label">
          {isTonight ? "Tonight" : formatNight(viewing)}
          <span className="daynav__sub">
            {nightGames.length} {nightGames.length === 1 ? "game" : "games"}
          </span>
        </span>
        <button
          type="button"
          className="daynav__btn"
          aria-label="Later night"
          disabled={index === 0}
          onClick={() => setIndex((current) => current - 1)}
        >
          ›
        </button>
      </div>

      <Card>
        {/*
          Every row here is derived from `players` and `games`, so before either
          has answered this is an empty table — indistinguishable from a night
          nobody turned up to. Wait, then say it.
        */}
        {isLoading ? (
          <Loading rows={4} />
        ) : visible.length === 0 ? (
          <Empty>Nobody played.</Empty>
        ) : (
          <div className="table-wrap">
            <table className="table table--standings">
              <thead>
                <tr>
                  <th scope="col">Player</th>
                  <th scope="col">Net</th>
                  <th scope="col">GP</th>
                  <th scope="col">W</th>
                  <th scope="col">L</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => (
                  <tr
                    key={row.playerId}
                    className={row.present ? "" : "row--absent"}
                    onClick={isTonight ? () => togglePresent(row.playerId) : undefined}
                    style={isTonight ? { cursor: "pointer" } : undefined}
                  >
                    <td>{row.displayName}</td>
                    <td>
                      <Money cents={row.netCents} />
                    </td>
                    <td className="num">{row.gamesPlayed}</td>
                    <td className="num">{row.gamesWon}</td>
                    <td className="num">{row.gamesLost}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* The instruction only makes sense once there are names to tap: over an
            empty table it reads as "nobody is here", which is the load window
            talking, not the roster. */}
        {isTonight && !isLoading ? (
          <>
            <p className="faint" style={{ margin: "0.75rem 0 0.4rem" }}>
              Tap a name to mark who's here. Only those players show up when you start a game.
            </p>
            {/*
              "Add player" sits with the list rather than with the actions
              below, because it answers the question you ask *at* the list: the
              person in front of you isn't on it. Secondary weight throughout —
              "New game" is the thing this screen is for.

              A link to `/join`, not a sheet. That route is the single intake
              screen — the same one the Settings QR code points at — so the
              person being handed the phone fills in the same form whether they
              scanned it or you tapped this. Reached from in here the code is
              already stored, so it opens straight on the email step.
            */}
            <div className="spread">
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={showAbsent}
                  onChange={(event) => setShowAbsent(event.target.checked)}
                />
                Show inactive
              </label>
              <Link className="btn btn--ghost" to="/join">
                Add player
              </Link>
            </div>
          </>
        ) : null}
      </Card>

      {/*
        Both actions are always reachable. Starting a new game while one is open
        simply leaves the old one in progress — that IS "finish later" — and it
        stays resumable from history. Hiding "new game" behind an open game was
        a dead end: there was no way out of a game you'd abandoned.
      */}
      {/*
        Not while loading, though: `live` is undefined until the games arrive,
        so this pair would render as the single big accent "New game" — the
        shape it takes when there is definitively nothing in progress. Tapping
        that during a mid-game refresh starts a second game. Better to show the
        actions a beat late than to show the wrong one immediately.
      */}
      {isTonight && !isLoading ? (
        <div className="stack" style={{ gap: "var(--gap-sm)" }}>
          {live ? (
            <Link className="btn btn--accent btn--block btn--lg" to={`/games/${live.id}/play`}>
              Continue game
            </Link>
          ) : null}
          <Link
            className={live ? "btn btn--block" : "btn btn--accent btn--block btn--lg"}
            to="/games/new"
          >
            New game
          </Link>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Winnings first, then most wins, then fewest losses, then an arbitrary but
 * stable order — see `tiebreakRank` for why it isn't `Math.random()`.
 */
function compare(nightKeyValue: string): (a: Row, b: Row) => number {
  return (a, b) =>
    // Sitting out is not a score. Somebody who hasn't played never outranks
    // somebody who has, whatever the money says — otherwise their nothing ties
    // with a real zero and the tiebreak drops them into the middle of the
    // table. Past nights list only players who played, so this is inert there.
    Number(b.played) - Number(a.played) ||
    b.netCents - a.netCents ||
    b.gamesWon - a.gamesWon ||
    a.gamesLost - b.gamesLost ||
    tiebreakRank(a.playerId, nightKeyValue) - tiebreakRank(b.playerId, nightKeyValue);
}

/** "2026-08-12" -> "Wed 12 Aug". */
function formatNight(key: string): string {
  const [year, month, day] = key.split("-").map(Number);
  if (!year || !month || !day) return key;
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}
