/**
 * @jest-environment jsdom
 *
 * Component test for `ChatAiSuggestions`.
 *
 * The network boundary is `useSuggestionFetcher` (it POSTs to
 * `/api/suggestions/*`), so it is mocked here. The tests cover what the
 * component renders for a given fetcher state and what it emits through its
 * callbacks. Expansion state lives in localStorage and is asserted directly.
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import type { IMessage } from "@nenichat/domain/Messages/domain/IMessage";
import type { SuggestionAction } from "@nenichat/domain/Suggestions/domain/ISuggestionAction";

import { ChatAiSuggestions } from "./chat-ai-suggestions";

const EXPANDED_KEY = "chat-ai-suggestions-expanded";

const mockFetcher = {
    suggestions: [] as SuggestionAction[],
    pendingCount: 0,
    isReloading: false,
    tokenStats: null as { promptTokens: number; completionTokens: number } | null,
    reload: jest.fn(),
};

jest.mock("@/hooks/use-suggestion-fetcher", () => ({
    useSuggestionFetcher: () => mockFetcher,
}));

const textSuggestion: SuggestionAction = {
    action: "send_message",
    label: "Saludar",
    text: "Hola, ¿cómo estás?",
};

const formSuggestion: SuggestionAction = {
    action: "open_form",
    label: "Crear pedido",
    formType: "order",
    data: { productId: 1 },
};

function message(overrides: Partial<IMessage> = {}): IMessage {
    return {
        id: "m1",
        chat_jid: "5511999999999@s.whatsapp.net",
        sender_jid: "5511999999999@s.whatsapp.net",
        content: "Hola",
        timestamp: "2026-01-01T00:00:00.000Z",
        is_from_me: false,
        media_type: "text",
        filename: "",
        url: "",
        file_length: 0,
        created_at: "2026-01-01T00:00:00.000Z",
        updated_at: "2026-01-01T00:00:00.000Z",
        ...overrides,
    };
}

function renderSuggestions(
    props: Partial<React.ComponentProps<typeof ChatAiSuggestions>> = {}
) {
    return render(
        <ChatAiSuggestions onSuggestionClick={jest.fn()} {...props} />
    );
}

beforeEach(() => {
    localStorage.clear();
    mockFetcher.suggestions = [];
    mockFetcher.pendingCount = 0;
    mockFetcher.isReloading = false;
    mockFetcher.tokenStats = null;
    mockFetcher.reload = jest.fn();
});

afterEach(() => {
    cleanup();
});

describe("ChatAiSuggestions rendering", () => {
    it("always shows the section header", () => {
        renderSuggestions();

        expect(screen.getByText("Respuestas rápidas")).toBeTruthy();
    });

    it("stays collapsed by default and renders no suggestions", () => {
        mockFetcher.suggestions = [textSuggestion, formSuggestion];

        renderSuggestions();

        expect(screen.queryByText("Saludar")).toBeNull();
        expect(screen.queryByText("Crear pedido")).toBeNull();
    });

    it("renders text and form suggestions when expanded", () => {
        localStorage.setItem(EXPANDED_KEY, "true");
        mockFetcher.suggestions = [textSuggestion, formSuggestion];

        renderSuggestions();

        expect(screen.getByText("Respuestas")).toBeTruthy();
        expect(screen.getByText("Saludar")).toBeTruthy();
        expect(screen.getByText("Pedidos detectados")).toBeTruthy();
        expect(screen.getByText("Crear pedido")).toBeTruthy();
    });

    it("shows only the sections that have suggestions", () => {
        localStorage.setItem(EXPANDED_KEY, "true");
        mockFetcher.suggestions = [textSuggestion];

        renderSuggestions();

        expect(screen.getByText("Respuestas")).toBeTruthy();
        expect(screen.queryByText("Pedidos detectados")).toBeNull();
    });
});

describe("ChatAiSuggestions suggestion clicks", () => {
    beforeEach(() => {
        localStorage.setItem(EXPANDED_KEY, "true");
        mockFetcher.suggestions = [textSuggestion, formSuggestion];
    });

    it("calls onSuggestionClick with the text for a send_message suggestion", () => {
        const onSuggestionClick = jest.fn();
        const onSuggestionAction = jest.fn();

        renderSuggestions({ onSuggestionClick, onSuggestionAction });

        fireEvent.click(screen.getByText("Saludar"));

        expect(onSuggestionClick).toHaveBeenCalledWith("Hola, ¿cómo estás?");
        expect(onSuggestionAction).not.toHaveBeenCalled();
    });

    it("calls onSuggestionAction with the action for an open_form suggestion", () => {
        const onSuggestionClick = jest.fn();
        const onSuggestionAction = jest.fn();

        renderSuggestions({ onSuggestionClick, onSuggestionAction });

        fireEvent.click(screen.getByText("Crear pedido"));

        expect(onSuggestionAction).toHaveBeenCalledWith(formSuggestion);
        expect(onSuggestionClick).not.toHaveBeenCalled();
    });

    it("does not call onSuggestionAction for a form suggestion when the prop is absent", () => {
        const onSuggestionClick = jest.fn();

        renderSuggestions({ onSuggestionClick });

        fireEvent.click(screen.getByText("Crear pedido"));

        expect(onSuggestionClick).not.toHaveBeenCalled();
    });

    it("disables suggestion buttons when disabled", () => {
        renderSuggestions({ disabled: true });

        expect((screen.getByText("Saludar").closest("button") as HTMLButtonElement).disabled).toBe(true);
        expect((screen.getByText("Crear pedido").closest("button") as HTMLButtonElement).disabled).toBe(true);
    });
});

describe("ChatAiSuggestions expansion", () => {
    it("expands and persists the state when the header is clicked", () => {
        mockFetcher.suggestions = [textSuggestion];

        renderSuggestions();

        fireEvent.click(screen.getByText("Respuestas rápidas"));

        expect(localStorage.getItem(EXPANDED_KEY)).toBe("true");
        expect(screen.getByText("Saludar")).toBeTruthy();
    });

    it("toggles the expand button title to Contraer when expanded", () => {
        localStorage.setItem(EXPANDED_KEY, "true");

        renderSuggestions();

        expect(screen.getByTitle("Contraer")).toBeTruthy();
        expect(screen.queryByTitle("Expandir")).toBeNull();
    });
});

describe("ChatAiSuggestions reload", () => {
    it("disables the reload button when there are no messages", () => {
        renderSuggestions();

        expect((screen.getByTitle("Recargar sugerencias") as HTMLButtonElement).disabled).toBe(true);
    });

    it("disables the reload button when the disabled prop is set", () => {
        renderSuggestions({ lastMessages: [message()], disabled: true });

        expect((screen.getByTitle("Recargar sugerencias") as HTMLButtonElement).disabled).toBe(true);
    });

    it("calls reload and expands the panel when clicked", () => {
        renderSuggestions({ lastMessages: [message()] });

        fireEvent.click(screen.getByTitle("Recargar sugerencias"));

        expect(mockFetcher.reload).toHaveBeenCalledTimes(1);
        expect(localStorage.getItem(EXPANDED_KEY)).toBe("true");
    });

    it("shows the analyzing label while reloading", () => {
        mockFetcher.isReloading = true;

        renderSuggestions({ lastMessages: [message()] });

        expect(screen.getByText("Analizando...")).toBeTruthy();
        expect((screen.getByTitle("Recargar sugerencias") as HTMLButtonElement).disabled).toBe(true);
    });
});

describe("ChatAiSuggestions loading and stats", () => {
    it("renders skeletons while reloading with no suggestions yet", () => {
        localStorage.setItem(EXPANDED_KEY, "true");
        mockFetcher.isReloading = true;
        mockFetcher.pendingCount = 2;

        const { container } = renderSuggestions({ lastMessages: [message()] });

        expect(container.querySelectorAll("div.animate-pulse")).toHaveLength(2);
        expect(screen.queryByText("Respuestas")).toBeNull();
    });

    it("shows token stats when not reloading", () => {
        localStorage.setItem(EXPANDED_KEY, "true");
        mockFetcher.tokenStats = { promptTokens: 120, completionTokens: 45 };

        renderSuggestions();

        expect(screen.getByText("120 input · 45 output")).toBeTruthy();
    });

    it("hides token stats while reloading", () => {
        localStorage.setItem(EXPANDED_KEY, "true");
        mockFetcher.isReloading = true;
        mockFetcher.pendingCount = 1;
        mockFetcher.tokenStats = { promptTokens: 120, completionTokens: 45 };

        renderSuggestions();

        expect(screen.queryByText("120 input · 45 output")).toBeNull();
    });
});
