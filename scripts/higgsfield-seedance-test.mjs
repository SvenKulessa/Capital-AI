// Manual, billable Seedance 2.5 smoke test. Server-side only.
// Credentials come from the GitHub secret HIGGSFIELD_API, mapped to
// HF_CREDENTIALS in the workflow. The value is never printed or logged.
import { config, higgsfield } from "@higgsfield/client/v2";

const credentials = process.env.HF_CREDENTIALS;
if (!credentials || !credentials.includes(":")) {
  console.error(
    "Blocked: HIGGSFIELD_API secret is missing or not in key-id:key-secret format.",
  );
  process.exit(2);
}

config({ credentials });

try {
  const result = await higgsfield.subscribe(
    "bytedance/seedance-2.5/text-to-video",
    {
      input: {
        prompt: "A cinematic scene at sunset",
        duration: 5,
        resolution: "720p",
        aspect_ratio: "16:9",
      },
      withPolling: true,
    },
  );

  if (result.status === "completed" && result.video?.url) {
    console.log(result.video.url);
  } else if (result.status === "nsfw") {
    console.error("Request was moderated (nsfw). No video generated.");
    process.exit(3);
  } else if (result.status === "failed") {
    console.error("Request failed. No video generated.");
    process.exit(4);
  } else {
    console.error(`Request did not complete (status=${result.status}). No success claimed.`);
    process.exit(5);
  }
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Higgsfield request error: ${message.replaceAll(credentials, "[redacted]")}`);
  process.exit(1);
}
