import { User } from '../types';

export const mockUsers: User[] = [
  {
    id: 'admin-1',
    name: 'Administrador',
    email: 'admin@agendaculturalcg.com',
    role: 'admin',
    active: true,
  },
  {
    id: 'curator-1',
    name: 'Curador Principal',
    email: 'curador@agendaculturalcg.com',
    role: 'curator',
    active: true,
  },
  {
    id: 'organizer-1',
    name: 'Organizador MC',
    email: 'organizador@agendaculturalcg.com',
    role: 'organizer',
    active: true,
  },
];
