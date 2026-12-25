import { describe, expect, it, vi } from "vitest";
import { inviteMediaUrl, resolveInviteProfile } from "../../server/invite-share-card.js";
import { renderInviteSvg } from "../../server/invite-pass.js";
import { getAffiliateShareImageUrl } from "../lib/affiliateShareImage";
import { buildInviteUrl } from "../lib/inviteLink";
import { DEFAULT_PASS, PASS_STYLES, BACKGROUNDS, backgroundId, passStyle, withPass } from "../lib/guestPass";

const cdn = "https://dehubcdn.ams3.cdn.digitaloceanspaces.com";
const lookup = async () => [{ owner_address: "0xAA" }];
const account = {
  address: "0xaa", displayName: "Kim & Co", username: "kim",
  avatarImageUrl: "statics/avatars/current.png", coverImageUrl: cdn + "/covers/new-photo.jpg",
};

describe("Personal invite artwork", () => {
  it("keeps background and ticket independent without exposing the original cover", async () => {
    const profile = await resolveInviteProfile("ABCD", lookup, async () => account);
    expect(backgroundId("constructor")).toBe("cover");
    const links = new Set<string>();
    for (const { id } of BACKGROUNDS) {
      for (const style of PASS_STYLES) links.add(withPass("/r/ABCD?n=123", style.id, id));
      const svg = renderInviteSvg(profile, "wide", { logo: "mark", avatar: "", banner: "cover.jpg", design: "echo", background: id });
      expect(svg.includes("M-148 0L-5 -3")).toBe(id === "rift" || id === "warp");
      expect(svg.includes('xlink:href="cover.jpg"')).toBe(id === "cover");
      expect(svg).not.toMatch(/NaN|undefined|Infinity/);
    }
    expect(links.size).toBe(110);
  });
  it("darkens a member's cover behind the headline and leaves the drawn backgrounds alone", async () => {
    const profile = await resolveInviteProfile("ABCD", lookup, async () => account);
    const shade = (banner: string, background = "cover", layout = "wide") => renderInviteSvg(profile, layout, { logo: "mark", avatar: "", banner, background })
      .match(/<linearGradient id="side">.*?<\/linearGradient>/)![0];
    expect(shade("cover.jpg")).toContain('stop-opacity="0.93"');
    for (const plain of [shade(""), shade("cover.jpg", "rift"), shade("cover.jpg", "cover", "welcome")]) expect(plain).toContain('stop-opacity="0.75"');
  });
  it("uses a bounded set of styles across all three exports, keeping the welcome image clean", async () => {
    const profile = await resolveInviteProfile("W".repeat(40), lookup, async () => account);
    expect(passStyle("bad&pass=echo")).toBe(DEFAULT_PASS);
    expect(withPass("/r/ABCD?n=123#end", "cut")).toBe("/r/ABCD?n=123&pass=cut#end");
    for (const layout of ["wide", "story", "square", "welcome"]) {
      const results = PASS_STYLES.map(({ id }) => {
        const svg = renderInviteSvg(profile, layout, { logo: "mark", avatar: "", banner: "", design: id });
        expect(svg).not.toMatch(/NaN|undefined|Infinity/);
        if (layout !== "welcome") expect(svg.replace(/<[^>]+>/g, "").replace(/\s/g, "")).toContain("W".repeat(40));
        return svg;
      });
      expect(new Set(results).size).toBe(layout === "welcome" ? 1 : 10);
    }
  });

  it("uses the active owner's stored photo and cover, including the upload suffix", async () => {
    const rows = vi.fn(lookup);
    const profile = await resolveInviteProfile("ABCD", rows, async () => account);
    expect(rows).toHaveBeenCalledWith(expect.stringContaining("code=eq.ABCD&active=eq.true"));
    expect(profile).toMatchObject({ avatar: cdn + "/avatars/current.png", banner: account.coverImageUrl });
    expect(inviteMediaUrl("https://elsewhere.example/avatars/current.png", "avatars")).toBe("");
    expect(inviteMediaUrl("covers/not-an-avatar.jpg", "avatars")).toBe("");
  });

  it("rejects inactive codes, mismatched accounts and restricted owners", async () => {
    const fetchAccount = vi.fn(async () => account);
    expect(await resolveInviteProfile("ABCD", async () => [], fetchAccount)).toBeNull();
    expect(fetchAccount).not.toHaveBeenCalled();
    for (const change of [{ address: "0xbb" }, { isBanned: true }, { isDeleted: "1" }]) {
      expect(await resolveInviteProfile("ABCD", lookup, async () => ({ ...account, ...change }))).toBeNull();
    }
  });

  it("changes the shared link when either photo changes without disclosing media paths", () => {
    const link = (user: typeof account) => buildInviteUrl("https://riftn.com", "ABCD", "Kim", user);
    const url = link(account);
    expect(url).toMatch(/^https:\/\/riftn\.com\/r\/ABCD\?n=g1[a-z0-9]{8}$/);
    expect(link({ ...account, avatarImageUrl: "avatars/updated.png" })).not.toEqual(url);
    expect(link({ ...account, coverImageUrl: "" })).not.toEqual(url);
    expect(getAffiliateShareImageUrl("abcd", "story")).toBe("https://riftn.com/_og/invite/v1/ABCD/story.png?v=1");
  });

  it("keeps both photos and the identity in every layout and omits the ticket on arrival", async () => {
    const profile = await resolveInviteProfile("ABCD", lookup, async () => account);
    for (const [layout, width, height] of [["wide", 1200, 630], ["square", 1080, 1080], ["story", 1080, 1920], ["welcome", 1200, 480]]) {
      const svg = renderInviteSvg(profile, layout, {
        logo: "mark", avatar: "portrait.png", banner: "cover.jpg",
        badges: [{ kind: "staking", name: "Crab", bounds: [0, 0, 128, 128], canvas: 128, uri: "crab.png" }],
        measure: (text: string) => text.length * 20,
      });
      expect(svg).toContain('font-family="Manrope"');
      expect(svg).toContain('xlink:href="mark"');
      for (const [, hex] of svg.matchAll(/(?:fill|stroke|stop-color)="#([a-f0-9]{3,6})"/gi)) {
        expect(hex).toMatch(/^([a-f0-9]{1,2})\1\1$/i);
      }
      expect(svg).toContain('data-profile-badge="Crab"');
      expect(svg).toContain('xlink:href="crab.png"');
      expect(svg.indexOf('data-profile-badge')).toBeGreaterThan(svg.indexOf("Kim &amp; Co"));
      expect(svg).toContain(`viewBox="0 0 ${width} ${height}"`);
      expect(svg).toContain('xlink:href="portrait.png"');
      expect(svg).toContain('xlink:href="cover.jpg"');
      expect(svg).toContain("Kim &amp; Co");
      expect(svg).toContain("@kim");
      expect(svg.includes("GUEST") && svg.includes("PASS")).toBe(layout !== "welcome");
      expect(svg.includes("ABCD")).toBe(layout !== "welcome");
    }
  });
});
