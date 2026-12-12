import { isIP } from "node:net";
import { AddressGuard } from "../../shared/utils/address-guard";
import type { FailureBody } from "../../types/events/event.types";

/** What the check of a media address found. */
export type MediaAddressCheck =
    | { readonly ok: true; readonly host: string }
    | { readonly ok: false; readonly host: string; readonly failure: FailureBody };

/**
 * The first check of a media address, when a request arrives: HTTPS, no
 * credentials, a host of `MEDIA_ALLOWED_HOSTS` when the list is not empty, and
 * no private address written as such. The engine checks the address again
 * when it reads it, resolving the host and every redirection, so a request
 * refused here would have failed there anyway, only later.
 */
export default class MediaAddress {
    /**
     * Checks an address.
     *
     * @param address - The address of the medium.
     * @param allowedHosts - The hosts that may be read; any public host when empty.
     * @param allowPrivate - Lets HTTP and private addresses through; tests and closed networks only.
     * @returns The host, and the failure when the address is refused.
     */
    public static check(address: string, allowedHosts: readonly string[], allowPrivate: boolean): MediaAddressCheck {
        let url: URL;

        try {
            url = new URL(address);
        } catch {
            return MediaAddress.refuse("", "The address of the medium is not valid.");
        }

        const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();

        if (url.protocol !== "https:" && !(allowPrivate && url.protocol === "http:")) return MediaAddress.refuse(host, "Only HTTPS addresses are read.");
        if (url.username || url.password) return MediaAddress.refuse(host, "Addresses with credentials are not read.");
        if (allowedHosts.length > 0 && !allowedHosts.includes(host)) return MediaAddress.refuse(host, `The host ${host} is not in the list of allowed hosts.`);
        if (!allowPrivate && (host === "localhost" || (isIP(host) > 0 && AddressGuard.isPrivate(host)))) return MediaAddress.refuse(host, "The address points to a private network.");

        return { ok: true, host };
    }

    private static refuse(host: string, message: string): MediaAddressCheck {
        return { ok: false, host, failure: { reason_code: "media_host_not_allowed", message, retryable: false, attempts: 0 } };
    }
}
