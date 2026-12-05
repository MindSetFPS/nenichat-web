/**
 * @jest-environment jsdom
 *
 * Component test for `MessageImage`.
 *
 * The component resolves a message's media URL through
 * `GET /api/messages/:id/media?phone=:jid` and then renders an <img>. The
 * boundary mocked here is `fetch`; the assertions cover the request it builds,
 * the callback it emits, the placeholder shown when there is no URL yet, and
 * the fallback for every failure path.
 *
 * The URL cache is module-level and private, so each test uses a fresh
 * `messageId` instead of resetting modules (a module reset would hand the
 * component a second copy of React and break hooks).
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

import MessageImage from "./message-image";

const fetchMock = jest.fn();

let seq = 0;
/** A stable, unique id per call so the module cache never leaks between tests. */
function nextId(label: string): string {
    seq += 1;
    return `${label}-${seq}`;
}

function jsonResponse(ok: boolean, body: unknown): Response {
    return {
        ok,
        json: () => Promise.resolve(body),
    } as unknown as Response;
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((res) => {
        resolve = res;
    });
    return { promise, resolve };
}

beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock as unknown as typeof fetch;
});

afterEach(() => {
    cleanup();
});

describe("MessageImage request", () => {
    it("requests media for the message and phone, URL-encoded", async () => {
        const messageId = nextId("id with space/slash");
        const chatJid = "5511 9999@s.whatsapp.net";
        fetchMock.mockResolvedValue(jsonResponse(true, { file_url: "/media/a.png" }));

        render(<MessageImage messageId={messageId} chatJid={chatJid} alt="foto" />);

        await waitFor(() =>
            expect(fetchMock).toHaveBeenCalledWith(
                `/api/messages/${encodeURIComponent(messageId)}/media?phone=${encodeURIComponent(chatJid)}`
            )
        );
    });

    it("does not call an optional onLoaded when the caller omits it", async () => {
        const messageId = nextId("id");
        fetchMock.mockResolvedValue(jsonResponse(true, { file_url: "/media/b.png" }));

        render(<MessageImage messageId={messageId} chatJid="jid" alt="foto" />);

        expect(await screen.findByAltText("foto")).toBeTruthy();
    });
});

describe("MessageImage success", () => {
    it("renders the resolved file_url and reports it via onLoaded", async () => {
        const messageId = nextId("id");
        const onLoaded = jest.fn();
        fetchMock.mockResolvedValue(jsonResponse(true, { file_url: "/media/photo.png" }));

        render(
            <MessageImage messageId={messageId} chatJid="jid" alt="foto" onLoaded={onLoaded} />
        );

        const img = (await screen.findByAltText("foto")) as HTMLImageElement;
        expect(img.getAttribute("src")).toBe("/media/photo.png");
        expect(onLoaded).toHaveBeenCalledWith("/media/photo.png");
    });

    it("shows the placeholder instead of an <img> until the URL arrives", () => {
        const messageId = nextId("id");
        fetchMock.mockReturnValue(deferred<Response>().promise);

        const { container } = render(
            <MessageImage messageId={messageId} chatJid="jid" alt="foto" />
        );

        expect(container.querySelector("img")).toBeNull();
        expect(screen.queryByAltText("foto")).toBeNull();
    });

    it("dims the image while loading and clears it on load", async () => {
        const messageId = nextId("id");
        fetchMock.mockResolvedValue(jsonResponse(true, { file_url: "/media/photo.png" }));

        render(<MessageImage messageId={messageId} chatJid="jid" alt="foto" />);

        const img = await screen.findByAltText("foto");
        expect(img.className).toContain("opacity-0");

        fireEvent.load(img);
        expect(img.className).not.toContain("opacity-0");
    });

    it("calls onClick when the image is clicked", async () => {
        const messageId = nextId("id");
        const onClick = jest.fn();
        fetchMock.mockResolvedValue(jsonResponse(true, { file_url: "/media/photo.png" }));

        render(
            <MessageImage messageId={messageId} chatJid="jid" alt="foto" onClick={onClick} />
        );

        fireEvent.click(await screen.findByAltText("foto"));
        expect(onClick).toHaveBeenCalledTimes(1);
    });
});

describe("MessageImage cache", () => {
    it("reuses the cached URL on remount without fetching again", async () => {
        const messageId = nextId("cached");
        const onLoaded = jest.fn();
        fetchMock.mockResolvedValue(jsonResponse(true, { file_url: "/media/cached.png" }));

        const first = render(
            <MessageImage messageId={messageId} chatJid="jid" alt="foto" />
        );
        await screen.findByAltText("foto");
        first.unmount();

        fetchMock.mockClear();
        onLoaded.mockClear();

        render(
            <MessageImage messageId={messageId} chatJid="jid" alt="foto" onLoaded={onLoaded} />
        );

        const img = await screen.findByAltText("foto");
        expect(img.getAttribute("src")).toBe("/media/cached.png");
        expect(fetchMock).not.toHaveBeenCalled();
        expect(onLoaded).toHaveBeenCalledWith("/media/cached.png");
    });
});

describe("MessageImage failure", () => {
    it("falls back to the placeholder when the response is not ok", async () => {
        const messageId = nextId("id");
        fetchMock.mockResolvedValue(jsonResponse(false, {}));

        const { container } = render(
            <MessageImage messageId={messageId} chatJid="jid" alt="foto" />
        );

        await waitFor(() => expect(container.querySelector("img")).toBeNull());
        expect(screen.queryByAltText("foto")).toBeNull();
    });

    it("falls back to the placeholder when fetch rejects", async () => {
        const messageId = nextId("id");
        fetchMock.mockRejectedValue(new Error("offline"));

        const { container } = render(
            <MessageImage messageId={messageId} chatJid="jid" alt="foto" />
        );

        await waitFor(() => expect(container.querySelector("img")).toBeNull());
    });

    it("falls back to the placeholder when the body is not JSON", async () => {
        const messageId = nextId("id");
        fetchMock.mockResolvedValue({
            ok: true,
            json: () => Promise.reject(new Error("bad json")),
        } as unknown as Response);

        const { container } = render(
            <MessageImage messageId={messageId} chatJid="jid" alt="foto" />
        );

        await waitFor(() => expect(container.querySelector("img")).toBeNull());
    });

    it("switches to the placeholder when the <img> itself errors", async () => {
        const messageId = nextId("id");
        fetchMock.mockResolvedValue(jsonResponse(true, { file_url: "/media/broken.png" }));

        const { container } = render(
            <MessageImage messageId={messageId} chatJid="jid" alt="foto" />
        );

        fireEvent.error(await screen.findByAltText("foto"));

        expect(container.querySelector("img")).toBeNull();
    });

    it("still routes clicks through the placeholder", async () => {
        const messageId = nextId("id");
        const onClick = jest.fn();
        fetchMock.mockResolvedValue(jsonResponse(false, {}));

        const { container } = render(
            <MessageImage messageId={messageId} chatJid="jid" alt="foto" onClick={onClick} />
        );

        await waitFor(() => expect(screen.queryByAltText("foto")).toBeNull());
        fireEvent.click(container.firstElementChild as HTMLElement);

        expect(onClick).toHaveBeenCalledTimes(1);
    });
});

describe("MessageImage unmount", () => {
    it("ignores a response that lands after unmount", async () => {
        const messageId = nextId("id");
        const onLoaded = jest.fn();
        const pending = deferred<Response>();
        fetchMock.mockReturnValue(pending.promise);

        const { unmount } = render(
            <MessageImage messageId={messageId} chatJid="jid" alt="foto" onLoaded={onLoaded} />
        );
        unmount();

        pending.resolve(jsonResponse(true, { file_url: "/media/late.png" }));

        await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
        expect(onLoaded).not.toHaveBeenCalled();
    });
});
