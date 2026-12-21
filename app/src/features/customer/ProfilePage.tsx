import { Plus, Repeat, LogOut } from "lucide-react";
import { Link, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { vendorStyle } from "@/components/app/vendor";
import { signOut } from "@/lib/auth-actions";
import { useAuth } from "@/lib/auth-context";
import { cn } from "@/lib/utils";
import { useCustomer } from "./context";
import { CustomerPage } from "./CustomerPage";

/** C6: who I am, my vendors (each separate), join another vendor, switch role, sign out. */
export default function ProfilePage() {
  const { name, vendors } = useCustomer();
  const { user, memberships } = useAuth();
  const navigate = useNavigate();
  return (
    <CustomerPage title="Profile" greeting={false}>
      <section className="rounded-[14px] border border-border bg-surface p-4">
        <p className="text-row font-bold">{name}</p>
        {user?.email && <p className="text-caption text-muted-foreground">{user.email}</p>}
      </section>
      <section aria-label="My vendors" className="flex flex-col gap-2">
        <h2 className="text-label font-bold text-muted-foreground">My vendors</h2>
        {vendors.map((v) => (
          <div key={v.bid} className="flex items-center gap-3 rounded-[14px] border border-border bg-surface px-4 py-3">
            <span className={cn("size-2.5 shrink-0 rounded-full", vendorStyle(v.index).dot)} aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="truncate text-row font-semibold">{v.name}</p>
              {v.profile?.phone && <a href={`tel:${v.profile.phone}`} className="text-caption font-semibold text-primary">{v.profile.phone}</a>}
            </div>
          </div>
        ))}
        <Button variant="outline" size="lg" block onClick={() => navigate("/join")}>
          <Plus />
          Join another vendor with a code
        </Button>
      </section>
      <div className="flex flex-col gap-2">
        <Link to="/switch" className="inline-flex h-12 items-center justify-center gap-2 rounded-[12px] border-[1.5px] border-border font-bold">
          <Repeat className="size-5" aria-hidden />
          {memberships.length ? "Switch to my business" : "Switch role / business"}
        </Link>
        <Button variant="ghost" block onClick={() => signOut().then(() => navigate("/welcome", { replace: true }))}>
          <LogOut />
          Sign out
        </Button>
      </div>
    </CustomerPage>
  );
}
