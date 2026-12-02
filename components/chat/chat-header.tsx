import { Avatar, AvatarFallback } from "../ui/avatar";
import ContactAvatar from "../contact-avatar";
import Link from "next/link";
import { IContact } from "@nenichat/domain/Contacts/domain/IContact";
import { getContactName } from "@nenichat/domain/Contacts/app/get-contact-name";

interface ChatHeaderProps {
    contact?: IContact;
    fallbackName?: string;
}

export default function ChatHeader({ contact, fallbackName }: ChatHeaderProps) {
    const contactName = getContactName(contact) || fallbackName || "Unknown"

    return (
        <div className="flex items-center justify-between w-full">
            <div className="">
                <div className="flex items-center gap-2 w-full ">
                    <Avatar>
                        <ContactAvatar seed={contactName} />
                        <AvatarFallback>
                            {contactName ? contactName.charAt(0).toUpperCase() : "C"}
                        </AvatarFallback>
                    </Avatar>
                    <div>

                        {contact?.id ? (
                            <Link href={`/contacts/${contact.id}`}>
                                <h1 className="text-lg md:text-xl font-bold ">{contactName}</h1>
                            </Link>
                        ) : (
                            <h1 className="text-lg md:text-xl font-bold ">{contactName}</h1>
                        )}
                    </div>
                </div>
            </div>
        </div>
    )
}
