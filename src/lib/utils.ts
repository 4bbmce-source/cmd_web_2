import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Formata a matrícula no padrão BMCE: 000000-0-X
 * Onde os primeiros 6 dígitos são números, depois 1 número, e o último caractere é número ou letra.
 */
export function formatMatricula(val: string): string {
  // Remove qualquer caractere que não seja letra ou número
  const clean = val.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();

  let part1 = clean.slice(0, 6).replace(/[^0-9]/g, "");
  let part2 = "";
  let part3 = "";

  if (clean.length > 6) {
    part2 = clean.slice(6, 7).replace(/[^0-9]/g, "");
  }
  if (clean.length > 7) {
    part3 = clean.slice(7, 8);
  }

  if (part3) return `${part1}-${part2}-${part3}`;
  if (part2 || clean.length > 6) return `${part1}-${part2}`;
  return part1;
}

export function isValidMatricula(val: string): boolean {
  return /^\d{6}-\d-[A-Z0-9]$/.test(val);
}

/**
 * Normaliza campos para comparação estrita de unicidade.
 */
export function normalizeMatricula(val: string): string {
  if (!val) return "";
  return formatMatricula(val).trim();
}

export function normalizeEmail(val?: string | null): string {
  if (!val) return "";
  return val.trim().toLowerCase();
}

export function normalizePhone(val?: string | null): string {
  if (!val) return "";
  return val.replace(/\D/g, "");
}

export interface UserDuplicateCheckItem {
  id?: string;
  matricula: string;
  email?: string;
  whatsapp?: string;
  nomeGuerra?: string;
}

export interface DuplicateCheckResult {
  isDuplicate: boolean;
  field?: "matricula" | "email" | "whatsapp";
  message?: string;
  existingUser?: any;
}

/**
 * Verifica se já existe um usuário com a mesma matrícula, e-mail ou contato (whatsapp).
 */
export function checkDuplicateUser(
  list: UserDuplicateCheckItem[],
  candidate: UserDuplicateCheckItem
): DuplicateCheckResult {
  const normMatricula = normalizeMatricula(candidate.matricula);
  const normEmail = normalizeEmail(candidate.email);
  const normPhone = normalizePhone(candidate.whatsapp);

  for (const existing of list) {
    if (candidate.id && existing.id === candidate.id) {
      continue;
    }

    // Check Matrícula
    if (normMatricula && normalizeMatricula(existing.matricula) === normMatricula) {
      return {
        isDuplicate: true,
        field: "matricula",
        message: `A matrícula ${normMatricula} já pertence ao militar ${existing.nomeGuerra || 'cadastrado'}. A matrícula é uma identificação única e intransferível.`,
        existingUser: existing
      };
    }

    // Check Email (only if both are non-empty)
    if (normEmail && existing.email && normalizeEmail(existing.email) === normEmail) {
      return {
        isDuplicate: true,
        field: "email",
        message: `O e-mail "${candidate.email}" já está cadastrado para o militar ${existing.nomeGuerra || 'cadastrado'}. O e-mail deve ser único e intransferível.`,
        existingUser: existing
      };
    }

    // Check WhatsApp / Contact (only if both are non-empty)
    if (normPhone && existing.whatsapp && normalizePhone(existing.whatsapp) === normPhone) {
      return {
        isDuplicate: true,
        field: "whatsapp",
        message: `O contato "${candidate.whatsapp}" já está registrado para o militar ${existing.nomeGuerra || 'cadastrado'}. O número de contato deve ser único.`,
        existingUser: existing
      };
    }
  }

  return { isDuplicate: false };
}

/**
 * Filtra e remove duplicatas de uma lista de usuários mantendo a versão mais completa/ativa.
 */
export function deduplicatePersonnelList<T extends UserDuplicateCheckItem>(list: T[]): T[] {
  const result: T[] = [];

  for (const item of list) {
    const dupIndex = result.findIndex(existing => {
      const sameMatricula = normalizeMatricula(existing.matricula) === normalizeMatricula(item.matricula);
      const sameEmail = item.email && existing.email && normalizeEmail(existing.email) === normalizeEmail(item.email);
      const samePhone = item.whatsapp && existing.whatsapp && normalizePhone(existing.whatsapp) === normalizePhone(item.whatsapp);
      return sameMatricula || sameEmail || samePhone;
    });

    if (dupIndex === -1) {
      result.push(item);
    } else {
      const existing = result[dupIndex];
      // Se o novo item tiver senha/ativo e o existente for pendente, substitui pelo novo item ativo
      const isItemActive = (item as any).status === "active" || !!(item as any).password;
      const isExistingActive = (existing as any).status === "active" || !!(existing as any).password;

      if (isItemActive && !isExistingActive) {
        result[dupIndex] = item;
      }
    }
  }

  return result;
}

/**
 * Valida a senha conforme requisito:
 * Mínimo 6 caracteres, contendo letra, número e caractere especial.
 */
export function validatePassword(password: string): { isValid: boolean; error?: string } {
  if (password.length < 6) {
    return { isValid: false, error: "A senha deve ter no mínimo 6 caracteres." };
  }
  if (!/[a-zA-Z]/.test(password)) {
    return { isValid: false, error: "A senha deve conter pelo menos uma letra." };
  }
  if (!/[0-9]/.test(password)) {
    return { isValid: false, error: "A senha deve conter pelo menos um número." };
  }
  if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`]/.test(password)) {
    return { isValid: false, error: "A senha deve conter pelo menos um caractere especial (ex: @, #, $, !)." };
  }
  return { isValid: true };
}

