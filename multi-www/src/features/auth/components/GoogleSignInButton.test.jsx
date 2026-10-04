import { render, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import GoogleSignInButton from "./GoogleSignInButton";

// Le Jest de react-scripts ne résout pas react-router v7 : on mocke la navigation.
const mockNavigate = jest.fn();
jest.mock("react-router-dom", () => ({
  useNavigate: () => mockNavigate,
  useLocation: () => ({ state: null }),
}), { virtual: true });

jest.mock("../../../lib/api/auth.api", () => ({
  authApi: {
    googleLogin: jest.fn(),
    me: jest.fn(),
  },
}));

function renderButton(Button) {
  const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <Button />
    </QueryClientProvider>,
  );
}

function loadComponent(clientId) {
  process.env.REACT_APP_GOOGLE_CLIENT_ID = clientId;
  return GoogleSignInButton;
}

afterEach(() => {
  delete window.google;
  delete process.env.REACT_APP_GOOGLE_CLIENT_ID;
  localStorage.clear();
});

test("n'affiche rien sans Client ID", () => {
  const { container } = renderButton(loadComponent(""));
  expect(container.innerHTML).toBe("");
});

test("envoie le credential Google au backend puis redirige", async () => {
  const { authApi } = require("../../../lib/api/auth.api");
  authApi.googleLogin.mockResolvedValue({ access_token: "a", refresh_token: "r" });
  authApi.me.mockResolvedValue({ id: "u1", role: "customer" });

  let googleCallback;
  window.google = {
    accounts: {
      id: {
        initialize: jest.fn(({ callback }) => { googleCallback = callback; }),
        renderButton: jest.fn(),
      },
    },
  };

  renderButton(loadComponent("test-client.apps.googleusercontent.com"));

  await waitFor(() => expect(window.google.accounts.id.initialize).toHaveBeenCalled());
  expect(window.google.accounts.id.initialize.mock.calls[0][0].client_id)
    .toBe("test-client.apps.googleusercontent.com");
  expect(window.google.accounts.id.renderButton).toHaveBeenCalled();

  googleCallback({ credential: "google-id-token" });

  await waitFor(() => expect(authApi.googleLogin).toHaveBeenCalled());
  expect(authApi.googleLogin.mock.calls[0][0]).toBe("google-id-token");
  await waitFor(() => expect(mockNavigate).toHaveBeenCalled());
  expect(mockNavigate.mock.calls[0][0]).toBe("/cart"); // customer → panier
  expect(localStorage.getItem("access_token")).toBe("a");
});
