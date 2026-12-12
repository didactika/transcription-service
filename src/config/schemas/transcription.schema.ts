import EnvironmentValues from "./environment-values";
import type { EnvironmentSection } from "../../types/config/environment-section.types";

/**
 * How transcriptions are accepted and shaped: which hosts a medium may come from,
 * how long the windows are, the default shape of the segments and how long a
 * result is kept.
 */
export const TranscriptionEnvironmentSchema: EnvironmentSection = {
    shape: {
        MEDIA_ALLOWED_HOSTS: EnvironmentValues.list(),
        ALLOW_PRIVATE_NETWORKS: EnvironmentValues.flag(false),
        WINDOW_SECONDS: EnvironmentValues.integer(600, 30, 3600),
        SEGMENT_MAX_CHARS: EnvironmentValues.integer(84, 10, 1000),
        SEGMENT_MAX_SECONDS: EnvironmentValues.integer(6, 1, 60),
        RESULT_RETENTION_HOURS: EnvironmentValues.integer(168, 1),
    },
};
