import { beforeEach, describe, expect, it } from "vitest";
import type { BookDetail } from "@/lib/api-types";
import { currentChapter, effectiveDuration, initialState, usePlayer } from "./store";

function makeBook(durations = [100, 200, 300]): BookDetail {
  return {
    id: "b1",
    slug: "b1",
    title: "Book",
    authorName: "Author",
    coverUrl: null,
    totalDurationSec: 600,
    ratingAvg: 0,
    ratingCount: 0,
    accessLevel: "free",
    description: null,
    language: "en",
    publishedYear: null,
    genres: [],
    chapters: durations.map((d, i) => ({ id: `c${i + 1}`, title: `Ch ${i + 1}`, order: i + 1, durationSec: d })),
  } as unknown as BookDetail;
}

const s = () => usePlayer.getState();

beforeEach(() => usePlayer.setState(initialState));

describe("player store", () => {
  it("load picks chapter by id", () => {
    s().load(makeBook(), { chapterId: "c2", positionSec: 30 });
    expect(s().chapterIndex).toBe(1);
    expect(s().position).toBe(30);
    expect(s().status).toBe("loading");
    expect(currentChapter(s())?.id).toBe("c2");
  });

  it("load unknown chapter falls back to first", () => {
    s().load(makeBook(), { chapterId: "nope", positionSec: 5 });
    expect(s().chapterIndex).toBe(0);
    expect(s().position).toBe(5);
  });

  it("skip clamps", () => {
    s().load(makeBook(), { positionSec: 10 });
    s().skip(-15);
    expect(s().position).toBe(0);
    s().setPosition(90);
    s().skip(30);
    expect(s().position).toBe(100);
  });

  it("skip forward with unknown duration does not rewind", () => {
    s().load(makeBook([0, 0, 0]), { positionSec: 50 });
    expect(effectiveDuration(s())).toBe(0);
    s().skip(30);
    expect(s().position).toBe(80);
    s().skip(-100);
    expect(s().position).toBe(0);
  });

  it("next and prev bounds", () => {
    s().load(makeBook(), { positionSec: 2 });
    s().prevChapter();
    expect(s().chapterIndex).toBe(0);
    expect(s().position).toBe(0);
    s().goToChapter(2);
    s().nextChapter();
    expect(s().chapterIndex).toBe(2);
  });

  it("prevChapter goes back a chapter when within 3s", () => {
    s().load(makeBook(), { chapterId: "c2", positionSec: 2 });
    s().prevChapter();
    expect(s().chapterIndex).toBe(0);
    expect(s().position).toBe(0);
  });

  it("prevChapter restarts current if past 3s", () => {
    s().load(makeBook(), { chapterId: "c2", positionSec: 12 });
    s().prevChapter();
    expect(s().chapterIndex).toBe(1);
    expect(s().position).toBe(0);
  });

  it("onChapterEnded advances", () => {
    s().load(makeBook(), { positionSec: 99 });
    s().onChapterEnded();
    expect(s().chapterIndex).toBe(1);
    expect(s().position).toBe(0);
    expect(s().status).toBe("loading");
  });

  it("onChapterEnded on last sets ended", () => {
    s().load(makeBook(), { chapterId: "c3" });
    s().onChapterEnded();
    expect(s().chapterIndex).toBe(2);
    expect(s().status).toBe("ended");
  });

  it("onChapterEnded with chapterEnd sleep pauses and resets sleep", () => {
    s().load(makeBook(), {});
    s().setSleep("chapterEnd");
    expect(s().sleep).toEqual({ kind: "chapterEnd" });
    s().onChapterEnded();
    // Resuming later continues with the next chapter at 0:00; the engine settles on "paused".
    expect(s().chapterIndex).toBe(1);
    expect(s().position).toBe(0);
    expect(s().status).toBe("loading");
    expect(s().autoplay).toBe(false);
    expect(s().sleep).toEqual({ kind: "off" });
  });

  it("setSleep timer sets endsAt", () => {
    const before = Date.now();
    s().setSleep(15);
    const sl = s().sleep;
    expect(sl.kind).toBe("timer");
    if (sl.kind === "timer") expect(sl.endsAt).toBeGreaterThanOrEqual(before + 15 * 60_000);
    s().setSleep("off");
    expect(s().sleep).toEqual({ kind: "off" });
  });

  it("stepRate", () => {
    s().setRate(1);
    s().stepRate(1);
    expect(s().rate).toBe(1.25);
    s().setRate(2);
    s().stepRate(1);
    expect(s().rate).toBe(2);
    s().setRate(0.75);
    s().stepRate(-1);
    expect(s().rate).toBe(0.75);
  });

  it("duration falls back to media metadata", () => {
    s().load(makeBook([0, 0, 0]), {});
    expect(effectiveDuration(s())).toBe(0);
    s().setDuration(1234);
    expect(effectiveDuration(s())).toBe(1234);
  });

  it("effectiveDuration falls back to chapter durationSec", () => {
    s().load(makeBook(), {});
    expect(effectiveDuration(s())).toBe(100);
  });

  it("play, pause, toggle", () => {
    s().load(makeBook(), {});
    s().setStatus("paused");
    s().play();
    expect(s().status).toBe("playing");
    s().toggle();
    expect(s().status).toBe("paused");
    s().toggle();
    expect(s().status).toBe("playing");
  });

  it("play after ended restarts the book", () => {
    s().load(makeBook(), { chapterId: "c3" });
    s().onChapterEnded();
    s().play();
    expect(s().chapterIndex).toBe(0);
    expect(s().position).toBe(0);
    expect(s().status).toBe("loading");
    expect(s().autoplay).toBe(true);
  });

  it.each([
    ["Back 15", () => s().skip(-15), 285],
    ["a seek", () => s().seek(120), 120],
    ["Previous", () => s().prevChapter(), 0],
  ])("%s from ended moves to paused at the new place, and play continues there", (_name, move, position) => {
    s().load(makeBook(), { chapterId: "c3" });
    s().onChapterEnded();
    move();
    expect(s()).toMatchObject({ status: "paused", chapterIndex: 2, position });
    s().play();
    expect(s()).toMatchObject({ status: "playing", chapterIndex: 2, position });
  });

  it("Forward 30 at the very end has nowhere to go and stays ended", () => {
    s().load(makeBook(), { chapterId: "c3" });
    s().onChapterEnded();
    s().skip(30);
    expect(s()).toMatchObject({ status: "ended", position: 300 });
  });

  it("volume clamps and mute toggles", () => {
    s().setVolume(2);
    expect(s().volume).toBe(1);
    s().setVolume(-1);
    expect(s().volume).toBe(0);
    s().toggleMute();
    expect(s().muted).toBe(true);
  });

  it("close resets", () => {
    s().load(makeBook(), { chapterId: "c2", positionSec: 5 });
    s().setExpanded(true);
    s().close();
    expect(s().book).toBeNull();
    expect(s().status).toBe("idle");
    expect(s().expanded).toBe(false);
    expect(s().chapterIndex).toBe(0);
  });

  it("close keeps rate, volume and muted", () => {
    s().setRate(1.5);
    s().setVolume(0.4);
    s().toggleMute();
    s().load(makeBook(), {});
    s().close();
    expect(s().rate).toBe(1.5);
    expect(s().volume).toBe(0.4);
    expect(s().muted).toBe(true);
  });

  it("goToChapter out of range is a no-op", () => {
    s().load(makeBook(), { positionSec: 7 });
    s().setStatus("paused");
    s().goToChapter(3);
    s().goToChapter(-1);
    expect(s().chapterIndex).toBe(0);
    expect(s().position).toBe(7);
    expect(s().status).toBe("paused");
  });

  it("goToChapter and load reset duration", () => {
    s().load(makeBook(), {});
    s().setDuration(99);
    s().goToChapter(1);
    expect(s().duration).toBe(0);
    s().setDuration(88);
    s().load(makeBook(), {});
    expect(s().duration).toBe(0);
  });

  it("setters ignore NaN, Infinity and negatives", () => {
    s().load(makeBook(), { positionSec: 10 });
    s().setDuration(50);
    s().setPosition(Number.NaN);
    s().setPosition(Number.POSITIVE_INFINITY);
    s().setPosition(-3);
    expect(s().position).toBe(10);
    s().setDuration(Number.NaN);
    s().setDuration(Number.POSITIVE_INFINITY);
    s().setDuration(-1);
    expect(s().duration).toBe(50);
    s().setVolume(0.5);
    s().setVolume(Number.NaN);
    s().setVolume(Number.POSITIVE_INFINITY);
    expect(s().volume).toBe(0.5);
  });

  it("load guards a non-finite start position", () => {
    s().load(makeBook(), { positionSec: Number.NaN });
    expect(s().position).toBe(0);
    s().load(makeBook(), { positionSec: Number.POSITIVE_INFINITY });
    expect(s().position).toBe(0);
  });

  it("play and toggle while loading record intent without overwriting loading", () => {
    s().load(makeBook(), {});
    expect(s().autoplay).toBe(false);
    s().play();
    expect(s().status).toBe("loading");
    expect(s().autoplay).toBe(true);
    s().toggle();
    expect(s().autoplay).toBe(false);
    s().toggle();
    expect(s().status).toBe("loading");
    expect(s().autoplay).toBe(true);
  });

  it("play from error retries by loading", () => {
    s().load(makeBook(), { positionSec: 20 });
    s().setStatus("error");
    s().play();
    expect(s().status).toBe("loading");
    expect(s().autoplay).toBe(true);
    expect(s().position).toBe(20);
  });

  it("chapter change while playing keeps autoplay", () => {
    s().load(makeBook(), {});
    s().setStatus("playing");
    s().nextChapter();
    expect(s().status).toBe("loading");
    expect(s().autoplay).toBe(true);
  });

  it("last chapter end puts position at duration", () => {
    s().load(makeBook(), { chapterId: "c3" });
    s().setPosition(250);
    s().onChapterEnded();
    expect(s().status).toBe("ended");
    expect(s().position).toBe(300);
  });

  it("chapterEnd sleep on the last chapter ends the book", () => {
    s().load(makeBook(), { chapterId: "c3" });
    s().setSleep("chapterEnd");
    s().onChapterEnded();
    expect(s().status).toBe("ended");
    expect(s().position).toBe(300);
    expect(s().sleep).toEqual({ kind: "off" });
  });
});
