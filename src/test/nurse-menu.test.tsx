import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useApprovedNurse } from "@/hooks/useApprovedNurse";

const mocks = vi.hoisted(() => ({ user: null as { id: string } | null, self: vi.fn() }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock("@/lib/nurseSelf", () => ({ nurseSelf: mocks.self }));

function MenuStatus() {
  return <p>{useApprovedNurse() ? "Nurse Dashboard" : "No nurse access"}</p>;
}
function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<MenuStatus />, {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
}
beforeEach(() => { vi.clearAllMocks(); mocks.user = { id: "firebase-nurse-uid" }; });
afterEach(cleanup);

it("shows the dashboard for an approved Firebase nurse without requiring a nurse claim", async () => {
  mocks.self.mockResolvedValue({ data: { nurse: { status: "approved" } }, error: null });
  mount();
  await screen.findByText("Nurse Dashboard");
  expect(mocks.self).toHaveBeenCalledWith({ action: "get" });
});
it.each(["pending", "rejected", null])("does not show the dashboard for status %s", async (status) => {
  mocks.self.mockResolvedValue({ data: { nurse: status ? { status } : null }, error: null });
  mount();
  await vi.waitFor(() => expect(mocks.self).toHaveBeenCalled());
  expect(screen.getByText("No nurse access")).toBeInTheDocument();
});
it("clears nurse access immediately when the signed-in account changes", async () => {
  mocks.self.mockResolvedValueOnce({ data: { nurse: { status: "approved" } }, error: null });
  mocks.self.mockResolvedValue({ data: { nurse: null }, error: null });
  const view = mount();
  await screen.findByText("Nurse Dashboard");
  mocks.user = { id: "another-firebase-uid" };
  view.rerender(<MenuStatus />);
  expect(screen.getByText("No nurse access")).toBeInTheDocument();
});
it("does not request nurse details for a signed-out visitor", () => {
  mocks.user = null;
  mount();
  expect(screen.getByText("No nurse access")).toBeInTheDocument();
  expect(mocks.self).not.toHaveBeenCalled();
});