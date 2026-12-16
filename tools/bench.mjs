/**
 * Asks a running deployment for COUNT transcriptions of one medium at once and
 * waits until every one is completed, then prints how long it took and how many
 * hours of audio per hour of clock that is.
 *
 *     BASE_URL=http://127.0.0.1:3000 TOKEN=svk_bench.… MEDIA_URL=https://media.example.org/lesson.wav \
 *       MEDIA_SECONDS=192 COUNT=40 node tools/bench.mjs
 */
const base = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const token = process.env.TOKEN ?? "";
const media = process.env.MEDIA_URL ?? "";
const seconds = Number(process.env.MEDIA_SECONDS ?? 0);
const count = Number(process.env.COUNT ?? 40);
const headers = { authorization: `Bearer ${token}`, "content-type": "application/json" };
const run = `bench-${Date.now()}`;

if (!token || !media || !seconds) {
    process.stderr.write("Set TOKEN, MEDIA_URL and MEDIA_SECONDS\n");
    process.exit(1);
}

const started = Date.now();

await Promise.all(Array.from({ length: count }, async (_, index) => {
    const response = await fetch(`${base}/v1/transcriptions`, { method: "POST", headers, body: JSON.stringify({ request: { reference: `${run}-${index}` }, media: { url: media } }) });

    if (response.status !== 201) throw new Error(`Asking answered ${response.status}`);
}));

const accepted = Date.now() - started;
let done = 0;

while (done < count) {
    await new Promise((resolve) => setTimeout(resolve, 250));

    let cursor = null;

    done = 0;

    do {
        const page = await (await fetch(`${base}/v1/transcriptions?status=completed&limit=200&cursor=${cursor ?? ""}`, { headers })).json();

        done += page.data.filter((item) => item.reference?.startsWith(run)).length;
        cursor = page.pagination.nextCursor ?? null;
    } while (cursor);

    if (Date.now() - started > 3_600_000) throw new Error(`Only ${done} of ${count} completed in an hour`);
}

const total = (Date.now() - started) / 1000;

process.stdout.write(`${JSON.stringify({ requests: count, accepted_ms: accepted, total_seconds: total, audio_hours: Number((count * seconds / 3600).toFixed(2)), audio_hours_per_hour: Math.round(count * seconds / total) })}\n`);
