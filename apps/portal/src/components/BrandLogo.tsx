import logoUrl from '../assets/oadl-logo.png';

// The company logo on a white plate: it is black artwork, so it would vanish
// on the dark theme without one. The artwork itself is not changed.
export function BrandLogo({ large = false }: { large?: boolean }) {
  return (
    <span className={large ? 'logo-plate large' : 'logo-plate'}>
      <img
        src={logoUrl}
        width={480}
        height={304}
        alt="Opembe Aura Distributors Limited (OADL)"
      />
    </span>
  );
}
