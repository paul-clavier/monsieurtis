import { expect, it } from "vitest";
import { splitLogin } from "./kubeconfig";

const config = (user: object) =>
    JSON.stringify({
        apiVersion: "v1",
        kind: "Config",
        "current-context": "work",
        clusters: [{ name: "cluster", cluster: { server: "https://k8s" } }],
        users: [{ name: "user", user }],
    });

it("keeps a token out of the file", () => {
    const { file, login } = splitLogin(
        config({ token: "visible" }),
        "/passing/login",
    );
    expect(file).not.toContain("visible");
    expect(file).toContain("https://k8s");
    expect(file).toContain("/passing/login");
    expect(JSON.parse(login)).toMatchObject({ status: { token: "visible" } });
});

it("keeps a certificate's key out of the file", () => {
    const encoded = Buffer.from("PEM KEY").toString("base64");
    const { file, login } = splitLogin(
        config({
            "client-certificate-data": encoded,
            "client-key-data": encoded,
        }),
        "/passing/login",
    );
    expect(file).not.toContain(encoded);
    expect(JSON.parse(login)).toMatchObject({
        status: { clientCertificateData: "PEM KEY", clientKeyData: "PEM KEY" },
    });
});

it("refuses a login it can't pass on", () => {
    expect(() =>
        splitLogin(config({ username: "a", password: "b" }), "/passing/login"),
    ).toThrow("set up again");
});
