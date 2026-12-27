import {fileStem} from './file-download';

describe('fileStem', () => {
  it.each([
    ['Preparation / Änderung', 'Preparation-Änderung'],
    ['Őssejt típus', 'Őssejt-típus'],
    ['नमूना संग्रह', 'नमूना-संग्रह'],
    ['細胞 "種類"', '細胞-種類'],
    ['../../etc/passwd', 'etc-passwd'],
    ['O\u030bssejt', 'Őssejt'],
    ['snake_case-1.0', 'snake_case-1-0'],
    ['///', 'cedar'],
    [undefined, 'cedar'],
  ])('names a file for %s', (name, stem) => {
    expect(fileStem(name)).toBe(stem);
  });

  it('keeps a long name to 80 characters without splitting one', () => {
    const stem = fileStem('𝒜'.repeat(100));
    expect([...stem]).toHaveLength(80);
    expect(() => encodeURIComponent(stem)).not.toThrow();
  });
});
