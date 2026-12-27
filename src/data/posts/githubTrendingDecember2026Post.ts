import { BlogPost } from '@/types/blog';

export const githubTrendingDecember2026Post: BlogPost = {
  id: 'github-trending-open-source-december-2026',
  slug: 'github-trending-open-source-december-2026',
  title: 'The 25 Fastest-Rising Open Source Projects of December 2026',
  excerpt: 'The 25 new open source projects with the most GitHub stars in early December 2026, ranked by stars and by stars per day, plus what 2,935 commits say about who wrote them.',
  content: `In six days, 13,841 people starred a 1.2 MB Rust program. The program is Sculta, a 3D modelling engine built for AI agents, and it tops this month's list of new open source projects on GitHub.

We searched GitHub for every public repository created between 24 November and 8 December 2026, ranked them by stars, and kept the top 25 that carry an open source licence. Then we downloaded each project's commit history and read it, because a star count says nothing about who did the work.

The short version: Sculta leads with 13,841 stars. Behind it are nvdriver (7,722), a Rust replacement for NVIDIA's Linux kernel driver, and llm.asm (6,726), which boots an AI model on a graphics card with no operating system underneath. Eight of the 25 are written in Rust. In 12 of them, at least one commit names an AI coding tool as co-author.

![The 10 most-starred new open source projects on GitHub in December 2026, led by Sculta with 13,841 stars and nvdriver with 7,722](/media/fig-oss-december-2026-top10.jpg)

## How we built this list

- Window: public repositories created from 24 November to 8 December 2026.
- Ranking: GitHub stars on 8 December 2026, from the GitHub search API.
- Licence: GitHub has to detect an open source licence. Repositories with no licence file, or one GitHub could not identify, are out.
- Left out: console compatibility layers, game ports and their launchers, tools that run macOS or iOS on non-Apple hardware, jailbreak tools, subscription and download-limit workarounds, an adult directory, and one fork whose fork count came to 51% of its stars.

Those rules removed 16 of the 41 most-starred new repositories. Most of the 16 belong to a single wave of projects porting one console game to PC.

## The 25 fastest-rising new projects

1. [Sculta](https://github.com/wrong-nebula/sculta) (Rust, 13,841 stars). A 1.2 MB 3D modelling engine that AI agents drive from the command line, as an alternative to running Blender without a screen.
2. [nvdriver](https://github.com/nvdriver/nvdriver) (Rust, 7,722 stars). A clean-room Linux kernel driver for NVIDIA graphics cards that works with NVIDIA's own unmodified libraries.
3. [llm.asm](https://github.com/alesha-pro/llm.asm) (Assembly, 6,726 stars). Boots straight onto an RTX 3090 and runs a Qwen model with no Linux, no CUDA and no NVIDIA driver.
4. [OpenGame](https://github.com/nexu-io/opengame) (TypeScript, 6,247 stars). Lets coding agents build Unity and Unreal games and publish them to itch.io, Telegram and WeChat.
5. [f*ck_data_brokers](https://github.com/gary23w/f-ck_data_brokers) (Python, 5,036 stars). One Python file that sends opt-out and deletion requests to data brokers from your own computer. [Project website](https://databrokers.dev/).
6. [Unlimited-SVG](https://github.com/baidu/Unlimited-SVG) (Python, 4,160 stars). Baidu research code that traces images into SVG vector files.
7. [Game-Anything](https://github.com/HKUDS/Game-Anything) (JavaScript, 3,524 stars). Turns a subject you want to learn into a game you play. It launched on 6 December.
8. [mcpfs](https://github.com/openai/mcpfs) (Rust, 3,247 stars). An OpenAI demo that mounts MCP servers as a read-only filesystem, so each tool runs as a shell command. OpenAI says it is not production ready.
9. [tdl-next](https://github.com/beautifulrem/tdl-next) (Rust, 2,828 stars). A resumable Telegram downloader, uploader and exporter for the terminal.
10. [ibelick/skills](https://github.com/ibelick/skills) (Markdown, 2,772 stars). A designer's set of agent skills for building interfaces.
11. [MFlashKV](https://github.com/MiniMax-AI/MFlashKV) (C++, 2,329 stars). MiniMax's library that lets GPU code read and write blocks on an NVMe drive directly. It ships with a paper.
12. [Captae](https://github.com/sol1560/Captae) (Rust, 2,251 stars). A media downloader and library for macOS, Windows and Linux with a browser extension.
13. [pixelcore](https://github.com/xikhar/pixelcore) (JavaScript, 1,912 stars). An agent skill for pixel art games and animations.
14. [Lyra](https://github.com/luka0x12/Lyra) (Python, 1,871 stars). A 326-million-parameter language model trained from scratch on one RTX 3060 Ti. The README says its author is 14.
15. [CPUI](https://github.com/DEEIX-AI/cpui) (Rust, 1,659 stars). A desktop interface framework that draws on the CPU and needs no graphics card. An idle window uses 27 MB of memory.
16. [Lumine 2](https://github.com/LumineResearch/Lumine2) (Python, 1,651 stars). An agent that plays PC games by watching the screen. Its authors report a full run of Cyberpunk 2077 in 23.7 hours.
17. [ohmwork](https://github.com/linjiejim/ohmwork) (TypeScript, 1,558 stars). A Chinese-language electronics course built from circuit simulations you can poke at.
18. [vsrustium](https://github.com/rokartur/vsrustium) (Rust, 1,472 stars). An attempt to rebuild Visual Studio Code in Rust.
19. [glsl-studies](https://github.com/gokayfem/glsl-studies) (GLSL, 1,401 stars). 547 procedural graphics studies, each with shader source and a rendered preview.
20. [formal-papers](https://github.com/google-deepmind/formal-papers) (Lean, 1,393 stars). Google DeepMind's collection of machine-checked mathematics and computer science proofs.
21. [NeDO](https://github.com/zhojyu/nedo) (Python, 1,383 stars). Research code for a neural solver that simulates deformable objects.
22. [keystone](https://github.com/seeARMS/keystone) (Python, 1,371 stars). Adds plain-English search and event descriptions to UniFi Protect cameras with models that run locally.
23. [grh-lean](https://github.com/lsernau/grh-lean) (Lean, 1,322 stars). A repository that says it holds a Lean 4 proof of the Generalized Riemann Hypothesis. We have not verified that claim and found no peer review of it.
24. [OpenAEO](https://github.com/wespreadjam/openaeo) (Python, 1,217 stars). An agent skill and playbooks for getting a product recommended by AI assistants.
25. [zword](https://github.com/sai2fast/zword) (Rust, 1,186 stars). A reverse engineering engine for AI agents that decompiles whole binaries. It was 38 hours old when we counted.

## Ranked by stars per day instead

A total favours whatever launched first. Divide each project's stars by its age in days and the order changes.

![Stars per day since launch for new GitHub projects in December 2026: Sculta 2,254, Game-Anything 1,316, zword 739, nvdriver 700 and MFlashKV 640](/media/fig-oss-december-2026-speed.jpg)

Sculta still leads at 2,254 stars a day. Game-Anything jumps from seventh to second at 1,316 a day. zword, last on the main list, ranks third at 739 a day. If it holds that pace for another week it passes everything except Sculta and nvdriver.

## We read 2,935 commits. 16% name an AI co-author.

AI coding tools can sign their work. When one writes a commit, it adds a "Co-authored-by" line to the commit message unless the developer turns that off. We cloned all 25 repositories and counted those lines in every non-merge commit made since 17 November.

Two projects, tdl-next and vsrustium, carry years of earlier history from the projects they continue, so we set them aside. The other 23 hold 2,935 commits. 479 of them name an AI tool. Claude appears in 461, Codex in 13, Copilot in 6 and Cursor in 1.

![Share of commits that carry an AI co-author line in 12 new GitHub projects, December 2026: ohmwork 94%, Captae 93%, ibelick/skills 92%, OpenAEO 70%, keystone 40%](/media/fig-oss-december-2026-ai-r2.jpg)

- ohmwork: 32 of 34 commits.
- Captae: 87 of 94.
- ibelick/skills: 11 of 12.
- OpenAEO: 21 of 30.
- keystone: 93 of 230.

Read these numbers as a floor. A developer who removes the line leaves no trace, so a project with zero marked commits, such as f*ck_data_brokers or CPUI, may still lean on AI tools.

The same history shows team size. nvdriver has commits from 86 different email addresses in 11 days, llm.asm from 44 and Sculta from 37. Six projects went public with five commits or fewer: mcpfs and grh-lean with one each, pixelcore with two, NeDO and zword with four, MFlashKV with five. Those are finished code published in one go, not projects built in the open.

## What happened to November's list

We went back to [the 20 projects from the November edition](/guides/github-trending-open-source-november-2026) and counted their stars again.

![Star growth of November 2026's trending GitHub projects between 24 November and 8 December: phonebox up 150%, rust-anything up 69%, Jane Street agent skills up 55%](/media/fig-oss-december-2026-nov-r2.jpg)

All 20 are still online. Together they went from 265,043 stars to 342,057, a 29% rise in 14 days.

- phonebox grew fastest, from 5,679 to 14,203 stars. It was 19th in November and would be 10th now.
- rust-anything added 69% and Jane Street's agent skills 55%.
- Craft Anything, November's leader, passed 50,000 and stands at 50,512.
- The two DeepSeek repositories stalled. The Superagent prototype gained 4% and has had no new code since 3 November.

## Languages and licences

Rust accounts for 8 of the 25 projects and Python for 7. TypeScript, JavaScript and Lean have two each. In November, Rust had 4 of 20.

MIT and Apache 2.0 split the list almost evenly with 11 projects each. Two use AGPL 3.0 and one, Sculta, uses GPL 3.0.

## Why Riftn tracks open source

Riftn is a social media protocol, and its web app is open source. We publish this list every month next to our [top 50 most active open source projects of 2026](/guides/top-50-most-active-open-source-projects-2026), which ranks long-running projects by commits and contributors.

Builders post launches, demos and release notes on Riftn. [Follow the open source conversation on Riftn](https://riftn.com).

## Frequently asked questions

### What is trending on GitHub in December 2026?

Sculta, a 3D modelling engine for AI agents, is the most-starred new project with 13,841 stars in six days. nvdriver and llm.asm follow with 7,722 and 6,726.

### Which new GitHub project is growing fastest?

Sculta, at 2,254 stars a day since launch. Game-Anything is second at 1,316 a day and zword third at 739.

### How much new open source code is written with AI?

In the 23 projects we could measure, 479 of 2,935 commits (16%) name an AI tool as co-author. That is a minimum, because developers can remove the line.

### How is this different from the GitHub Trending page?

GitHub Trending counts stars gained by any repository, including projects that are years old. This list counts only repositories created in the window.

### When is the next edition?

Early January 2027. It will cover repositories created after 8 December 2026.

Data: GitHub search API and each project's public commit history, collected on 8 December 2026. Star counts change daily.

Comparing social networks too? See the [best decentralized social media platforms](/guides/best-decentralised-social-media-platforms-2026) and the [top 10 alternative social media apps](/guides/top-10-alternative-social-media-apps-2026).`,
  bannerImage: '/media/github-trending-open-source-december-2026-card.jpg',
  bannerImageAlt: 'December risers: the 25 fastest-rising new open source projects on GitHub in December 2026',
  author: { name: 'Riftn Team' },
  publishedAt: '2026-12-08T22:00:00.000Z',
  updatedAt: '2026-12-08T22:00:00.000Z',
  tags: ['Open Source', 'GitHub', 'GitHub Trending', 'AI Agents', 'Rust', 'Riftn'],
  readingTime: 8,
  featured: false,
  status: 'published',
  seoTitle: 'Trending Open Source Projects, December 2026: The 25 Fastest Risers',
  seoDescription: 'The 25 new open source projects gaining GitHub stars fastest in December 2026, ranked by stars and stars per day, with commit data on AI co-authors.',
};
