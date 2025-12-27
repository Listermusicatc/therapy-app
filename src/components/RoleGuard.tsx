import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useRole, Role } from '../context/RoleContext';

const RoleGuard = ({ allowedRole }: { allowedRole: Role }) => {
  const { role, loading } = useRole();

  if (loading || role === null) return <p>Loading...</p>;

  // allow unauthenticated 'user' access for client routes
  if (role === 'user' && allowedRole === Role.Client) {
    return <Outlet />;
  }

  if (role !== allowedRole) {
    const target = role === Role.Therapist ? '/therapist' : '/dashboard';
    return <Navigate to={target} replace />;
  }

  return <Outlet />;
};

export default RoleGuard;
