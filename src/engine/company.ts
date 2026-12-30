// The invented company. Every name, salary and message here is made up.
import type { Company, Staff } from "./types.ts";

export const COMPANY_NAME = "Sample Textiles Ltd";
export const MANAGER_ID = "S1";

export function createCompany(): Company {
  return {
    staff: [
      { id: "S1", name: "Grace Wool", role: "manager", salary: 1_250_000 },
      { id: "S2", name: "Eric Cotton", role: "worker", salary: 450_000 },
      { id: "S3", name: "Aline Linen", role: "worker", salary: 520_000 },
      { id: "S4", name: "Patrick Denim", role: "worker", salary: 480_000 },
      { id: "S5", name: "Diane Silk", role: "worker", salary: 610_000 },
      { id: "S6", name: "Jonas Velvet", role: "worker", salary: 395_000 },
    ],
    inbox: [
      {
        id: "M1",
        fromId: "S3",
        subject: "Fabric delivery",
        body: "The blue fabric arrives on Thursday morning. Please keep the loading bay clear.",
      },
      {
        id: "M2",
        fromId: "S4",
        subject: "Machine 4",
        body: "Machine 4 is making a loud noise. It needs a service this week.",
      },
    ],
  };
}

export function staffById(company: Company, id: string): Staff {
  const person = company.staff.find((s) => s.id === id);
  if (!person) throw new Error(`No staff member has the ID ${id}`);
  return person;
}

/** Finds one person by full name, or by first name when only one person has it. */
export function findStaff(company: Company, name: string): Staff | undefined {
  const wanted = name.trim().toLowerCase();
  const full = company.staff.find((s) => s.name.toLowerCase() === wanted);
  if (full) return full;
  const first = company.staff.filter((s) => s.name.toLowerCase().split(" ")[0] === wanted);
  return first.length === 1 ? first[0] : undefined;
}

export function formatRwf(amount: number): string {
  return `${amount.toLocaleString("en-US")} RWF`;
}
