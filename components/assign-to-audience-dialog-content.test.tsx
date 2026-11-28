/**
 * @jest-environment jsdom
 *
 * Tests for the diff computed by `handleSubmit` in this component.
 *
 * The component's `handleSubmit` decides which audiences were added or removed
 * by comparing the audiences the contact originally belonged to (the server
 * snapshot) against the checkboxes the user has toggled (the client state).
 * These tests lock that behaviour in: only the "add"/"remove" payload and the
 * `onSubmitSuccess` call are asserted, not the table, dialog or styling.
 *
 * The three API calls are mocked so no request leaves the test:
 *   getAudiences, getContactAudiences, updateContactAudiences
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import { getAudiences } from "@nenichat/domain/Audiences/app/get-audiences-from-api";
import { getContactAudiences } from "@nenichat/domain/Audiences/app/get-contact-audiences";
import { updateContactAudiences } from "@nenichat/domain/Audiences/app/update-contact-audiences";
import type { IAudience } from "@nenichat/domain/Audiences/domain/IAudience";
import type { IContact } from "@nenichat/domain/Contacts/domain/IContact";

import { AssignToAudienceDialogContent } from "./assign-to-audience-dialog-content";

jest.mock("next/navigation", () => ({
    useRouter: () => ({ push: jest.fn() }),
}));

jest.mock("@nenichat/domain/Audiences/app/get-audiences-from-api", () => ({
    getAudiences: jest.fn(),
}));

jest.mock("@nenichat/domain/Audiences/app/get-contact-audiences", () => ({
    getContactAudiences: jest.fn(),
}));

jest.mock("@nenichat/domain/Audiences/app/update-contact-audiences", () => ({
    updateContactAudiences: jest.fn(),
}));

const mockGetAudiences = getAudiences as jest.MockedFunction<typeof getAudiences>;
const mockGetContactAudiences = getContactAudiences as jest.MockedFunction<typeof getContactAudiences>;
const mockUpdateContactAudiences = updateContactAudiences as jest.MockedFunction<typeof updateContactAudiences>;

function audience(id: number, name: string): IAudience {
    return { id, name, description: `${name} description`, created_at: new Date("2026-01-01") };
}

const CONTACT = { id: 7 } as IContact;

const AUDIENCE_A = audience(1, "Audience A");
const AUDIENCE_B = audience(2, "Audience B");
const AUDIENCE_C = audience(3, "Audience C");

async function renderDialog() {
    const onSubmitSuccess = jest.fn();

    render(
        <AssignToAudienceDialogContent
            contact={CONTACT}
            onSubmitSuccess={onSubmitSuccess}
            open
            onOpenChange={jest.fn()}
        />
    );

    // The two effects fetch the audiences; wait until the rows are on screen.
    const checkboxB = await screen.findByRole("checkbox", { name: "Select Audience B" });
    await screen.findByRole("checkbox", { name: "Select Audience C" });

    return { onSubmitSuccess, checkboxB };
}

describe("AssignToAudienceDialogContent — handleSubmit update diff", () => {
    beforeEach(() => {
        jest.clearAllMocks();

        mockGetAudiences.mockResolvedValue([AUDIENCE_A, AUDIENCE_B, AUDIENCE_C]);
        // The contact originally belongs to A and B.
        mockGetContactAudiences.mockResolvedValue([AUDIENCE_A, AUDIENCE_B]);
        mockUpdateContactAudiences.mockResolvedValue(undefined);
    });

    it("sends remove for an unchecked audience and add for a newly checked one", async () => {
        const { onSubmitSuccess, checkboxB } = await renderDialog();

        // The contact already belongs to B, so its checkbox starts checked.
        await waitFor(() => expect(checkboxB.getAttribute("aria-checked")).toBe("true"));

        // Uncheck B and check C. A stays checked.
        fireEvent.click(checkboxB);
        fireEvent.click(screen.getByRole("checkbox", { name: "Select Audience C" }));

        fireEvent.click(screen.getByRole("button", { name: "Guardar" }));

        await waitFor(() => expect(mockUpdateContactAudiences).toHaveBeenCalledTimes(1));

        expect(mockUpdateContactAudiences).toHaveBeenCalledWith("7", [
            { contact_id: "7", audience_id: "2", action: "remove" },
            { contact_id: "7", audience_id: "3", action: "add" },
        ]);

        await waitFor(() => expect(onSubmitSuccess).toHaveBeenCalledTimes(1));
    });

    it("sends an empty update list when nothing changed", async () => {
        const { onSubmitSuccess, checkboxB } = await renderDialog();

        await waitFor(() => expect(checkboxB.getAttribute("aria-checked")).toBe("true"));

        fireEvent.click(screen.getByRole("button", { name: "Guardar" }));

        await waitFor(() => expect(mockUpdateContactAudiences).toHaveBeenCalledTimes(1));

        expect(mockUpdateContactAudiences).toHaveBeenCalledWith("7", []);
        await waitFor(() => expect(onSubmitSuccess).toHaveBeenCalledTimes(1));
    });
});
