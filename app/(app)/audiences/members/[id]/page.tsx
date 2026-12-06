"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Spinner } from "@/components/ui/spinner";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import { IContact } from '@nenichat/domain/Contacts/domain/IContact';
import { IAudience } from '@nenichat/domain/Audiences/domain/IAudience';
import { AudienceForm } from "@/components/forms/AudienceForm";
import updateAudienceMembers from "@nenichat/domain/Audiences/app/update-audience-members-from-api";
import { DataTable } from "@/components/data-table";
import { columns } from "../../../../../components/audiences/columns";
import { Toggle } from "@/components/ui/toggle";
import { getAudienceDetails } from "@nenichat/domain/Audiences/app/get-audience-details-from-api";
import { getAudienceMembers } from "@nenichat/domain/Audiences/app/get-audience-members-from-api";
import { getAudienceUnselectedContacts } from "@nenichat/domain/Audiences/app/get-audience-unselected-contacts";
import updateAudienceDetailsFromApi from "@nenichat/domain/Audiences/app/update-audience-details-from-api";
import { PageHeader } from "@/components/ui/page-header";

// takes a list of contacts and returns an object with the contact ids as keys and true as values
function createInitialRowSelection(contactList: IContact[]) {
  return contactList.reduce((acc, member) => {
    if (member.id) {
      acc[String(member.id)] = true;
    }
    return acc;
  }, {} as { [key: string]: boolean });
}

export default function AudienceMembersPage() {
  const params = useParams();
  const audienceId = params.id as string;
  const router = useRouter();

  const [loadedAudienceId, setLoadedAudienceId] = useState<string | null>(null);
  const isLoading = loadedAudienceId !== audienceId;
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [audienceDetails, setAudienceDetails] = useState<IAudience | null>(null);

  const [audienceMembers, setAudienceMembers] = useState<IContact[]>([]);

  const [showSelectColumn, setShowSelectColumn] = useState(false);
  const [rowSelection, setRowSelection] = useState<{ [key: string]: boolean }>({});
  const [allContactsFetched, setAllContactsFetched] = useState(false); // to prevent fetching the contacts multiple times

  const [initialMembersIds, setInitialMembersIds] = useState<{ [key: string]: boolean }>({});
  const selectionInitialized = useRef(false);

  // const hasChanges = selectedContactIds.size !== initialSelectedContactIds.size || ![...selectedContactIds].every((id) => initialSelectedContactIds.has(id));

  const fetchMembersAndAudience = useCallback(() => {
    return getAudienceDetails(audienceId)
      .then((audienceDetails) => {
        if (audienceDetails) setAudienceDetails(audienceDetails);
        return getAudienceMembers(audienceId);
      })
      .then((initialMembers) => {
        setAudienceMembers(initialMembers);
        if (!selectionInitialized.current) {
          setInitialMembersIds(createInitialRowSelection(initialMembers));
          selectionInitialized.current = true;
        }
      })
      .catch((error) => {
        console.error("Failed to fetch audience details or members:", error);
        toast.error("Failed to load audience details or members.");
      })
      .finally(() => {
        setLoadedAudienceId(audienceId);
      });
  }, [audienceId]);

  // fetch audience and members on mount
  useEffect(() => {
    selectionInitialized.current = false;
    fetchMembersAndAudience();
  }, [fetchMembersAndAudience]);

  const handleEditAudienceDetails = async (name: string, description: string) => {
    if (!audienceDetails) return;

    try {
      const response = await updateAudienceDetailsFromApi(audienceId, name, description);
      if (!response.ok) {
        throw new Error("Failed to update audience");
      }
      setIsEditDialogOpen(false);
      toast.success(`Audience "${name}" updated!`);
      fetchMembersAndAudience(); // Refresh the data
    } catch (error) {
      console.error("Error updating audience:", error);
      toast.error("Failed to update audience.");
    }
  };

  const handleSaveMembers = async () => {
    try {
      await updateAudienceMembers(rowSelection, audienceId);
      toast.success(`Members for "${audienceDetails?.name}" saved!`);
      router.push("/audiences");
    } catch (error) {
      console.error("Error saving audience members:", error);
      toast.error("Failed to save audience members.");
    }
  };

  async function onToggleChangeMembers() {
    setShowSelectColumn(!showSelectColumn);
    if (!allContactsFetched) {
      const contactsNotInAudience = await getAudienceUnselectedContacts(audienceId);
      setAllContactsFetched(true);
      setAudienceMembers([...audienceMembers, ...contactsNotInAudience]);
    }
    // if some rows are selected, but we hide the select column, the selected rows are still highlighted
    if (showSelectColumn) {
      setRowSelection({});
    } else {
      setRowSelection(initialMembersIds);
    }
  }

  return (
    <>
      {
        isLoading ? (
          <Spinner className="h-5 w-5" />
        ) : (
          <>
            <PageHeader title={`Miembros de ${audienceDetails?.name || 'Loading...'}`}>
              <Button onClick={handleSaveMembers} size="sm" variant="secondary">Guardar cambios</Button>
              <Toggle variant="outline" size="sm" onClick={onToggleChangeMembers}>
                Cambiar miembros
              </Toggle>
              <Button onClick={() => setIsEditDialogOpen(true)} size="sm" variant="outline">
                Editar audiencia
              </Button>
            </PageHeader>

            <DataTable
              rowSelection={rowSelection}
              filterMode="global"
              onRowSelectionChange={setRowSelection}
              columns={columns}
              getRowId={(row) => String(row.id)}
              showSelectColumn={showSelectColumn}
              selectedDateDefault="all-time"
              data={audienceMembers}
            />
          </>
        )
      }

      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Edit Audience</DialogTitle>
            <DialogDescription>
              Make changes to your audience here. Click save when you&apos;re done.
            </DialogDescription>
          </DialogHeader>
          {audienceDetails && (
            <AudienceForm
              initialData={{
                name: audienceDetails.name,
                description: audienceDetails.description || '',
              }}
              onSubmit={handleEditAudienceDetails}
              onCancel={() => setIsEditDialogOpen(false)}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}