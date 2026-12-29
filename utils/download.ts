/** 글을 JSON 파일로 내려받는다 */
export const downloadJson = (text: string, fileName: string) =>
    downloadFile(new File([text], fileName, { type: 'application/json' }));

export const downloadFile = (file: File) => {
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
};
