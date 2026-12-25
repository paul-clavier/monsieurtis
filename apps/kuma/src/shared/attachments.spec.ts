import { expect, it } from "vitest";
import { fileOfArtefact, kindOfFile, parseCsv } from "./artefact-kinds";
import { asTyped, splitFiles, withFiles } from "./attachments";

it("finds the files of a message again", () => {
    const message = withFiles("Look", ["/a/b c.png", "/a/d.pdf"]);
    expect(splitFiles(message)).toEqual({
        text: "Look",
        files: ["/a/b c.png", "/a/d.pdf"],
    });
    expect(asTyped(message)).toBe("Look\n/a/b c.png\n/a/d.pdf");
    expect(splitFiles(withFiles("", ["/x"]))).toEqual({
        text: "",
        files: ["/x"],
    });
    expect(withFiles("Look", [])).toBe("Look");
});

it("reads tables", () => {
    expect(parseCsv('a,b\r\n"x, ""y""\nz",2\n')).toEqual([
        ["a", "b"],
        ['x, "y"\nz', "2"],
    ]);
    expect(parseCsv("a;b\n1,5;2")).toEqual([
        ["a", "b"],
        ["1,5", "2"],
    ]);
});

it("makes a file of an artefact", () => {
    expect(kindOfFile("a/B.PNG").kind).toBe("image");
    expect(
        fileOfArtefact("Q1: sales/costs", { kind: "csv", content: "a" }),
    ).toEqual({ name: "Q1- sales-costs.csv", data: "a", encoding: "utf8" });
    expect(
        fileOfArtefact("logo.svg", {
            kind: "image",
            content: "data:image/svg+xml;base64,AAAA",
        }),
    ).toEqual({ name: "logo.svg", data: "AAAA", encoding: "base64" });
});
