import React from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { history } from './history';

export interface match<P = Record<string, string | undefined>> {
  params: P;
  isExact: boolean;
  path: string;
  url: string;
}

export interface RouteComponentProps<P = Record<string, string | undefined>> {
  history: typeof history & {
    push: (path: string, state?: any) => void;
    replace: (path: string, state?: any) => void;
    goBack: () => void;
  };
  location: ReturnType<typeof useLocation>;
  match: match<P>;
}

export function withRouter<T extends object>(
  Component: React.ComponentType<T>
): React.FC<Omit<T, keyof RouteComponentProps>> {
  const Wrapped: React.FC<Omit<T, keyof RouteComponentProps>> = (props) => {
    const location = useLocation();
    const navigate = useNavigate();
    const params = useParams();
    const routeProps: RouteComponentProps = {
      history: {
        ...history,
        push: (path: any, state?: any) => navigate(path, { state }),
        replace: (path: any, state?: any) =>
          navigate(path, { replace: true, state }),
        goBack: () => navigate(-1),
      } as any,
      location,
      match: {
        params: params as Record<string, string | undefined>,
        isExact: true,
        path: location.pathname,
        url: location.pathname,
      },
    };
    return <Component {...(props as T)} {...routeProps} />;
  };
  Wrapped.displayName = `withRouter(${
    Component.displayName || Component.name || 'Component'
  })`;
  return Wrapped;
}
