export default function CopyRight(props) {
    const { className = '' } = props;

    return (
        <p className={`text-ink-faint ${className}`}>
            © {new Date().getFullYear()} OpenMarket Inc. All rights reserved.
        </p>
    )
}
