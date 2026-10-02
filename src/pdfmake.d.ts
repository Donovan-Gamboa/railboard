// pdfmake 0.3 ships no types. This is the part RailBoard uses.
declare module 'pdfmake/build/pdfmake' {
  const pdfMake: {
    addVirtualFileSystem(files: Record<string, string>): void;
    createPdf(document: Record<string, unknown>): { getBuffer(): Promise<Uint8Array> };
  };
  export default pdfMake;
}
declare module 'pdfmake/build/vfs_fonts' {
  const files: Record<string, string>;
  export default files;
}
